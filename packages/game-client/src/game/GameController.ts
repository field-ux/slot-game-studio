// GameController — orchestrates API, renderer, audio, and state machine
// Single source of truth for game flow

import { GameStateMachine } from './GameState';
import type { GameRenderer } from '../renderer/GameRenderer';
import type { SoundManager } from '../audio/SoundManager';
import { GameAPI }           from '../api/GameAPI';
import {
  BET_OPTIONS, DEFAULT_BET_INDEX,
  FREE_SPINS_COUNT, FREE_SPINS_MULTIPLIER, FREE_SPINS_TRIGGER_COUNT,
  SCATTER_ID, SCATTER_PAYS,
} from '../config';
import type { SpinResult } from '../types';

// Autoplay step sequence: pressing AUTO cycles through these values
const AUTOPLAY_STEPS = [5, 10, 25, 50];

export class GameController {
  private readonly fsm    = new GameStateMachine();
  private readonly api    = new GameAPI();

  private betIndex  = DEFAULT_BET_INDEX;
  private balance   = 1000.00;
  private lastWin   = 0;

  private freeSpinsRemaining = 0;
  private freeSpinsTotal     = 0;

  // New: autoplay & turbo state
  private autoplayCount      = 0;   // 0 = off; >0 = spins remaining
  private turboMode          = false;

  constructor(
    private readonly renderer: GameRenderer,
    private readonly sound: SoundManager,
  ) {
    this.bindUICallbacks();
    this.fsm.onChange((state) => this.onStateChange(state));
  }

  private bindUICallbacks(): void {
    const { ui } = this.renderer;
    ui.setBalance(this.balance);
    ui.setBet(this.currentBet);
    ui.setWin(0);
  }

  get currentBet(): number {
    return BET_OPTIONS[this.betIndex];
  }

  async init(): Promise<void> {
    try {
      const resp = await this.api.getBalance();
      this.balance = resp.balance;
      this.renderer.ui.setBalance(this.balance);
    } catch {
      // Use demo balance
    }
  }

  // ---- UI callbacks ----

  handleSpin(): void {
    if (!this.fsm.canTransition('SPINNING')) return;
    if (this.balance < this.currentBet && this.freeSpinsRemaining === 0) {
      this.renderer.ui.setSpinText('SEM SALDO');
      setTimeout(() => this.renderer.ui.setSpinText('GIRAR'), 1500);
      // Cancel autoplay on insufficient balance
      if (this.autoplayCount > 0) this.stopAutoplay();
      return;
    }
    this.startSpin();
  }

  handleBetUp(): void {
    if (!this.fsm.is('IDLE')) return;
    this.betIndex = Math.min(BET_OPTIONS.length - 1, this.betIndex + 1);
    this.renderer.ui.setBet(this.currentBet);
  }

  handleBetDown(): void {
    if (!this.fsm.is('IDLE')) return;
    this.betIndex = Math.max(0, this.betIndex - 1);
    this.renderer.ui.setBet(this.currentBet);
  }

  handleMaxBet(): void {
    if (!this.fsm.is('IDLE')) return;
    this.betIndex = BET_OPTIONS.length - 1;
    this.renderer.ui.setBet(this.currentBet);
  }

  handleToggleMute(): void {
    this.sound.muted = !this.sound.muted;
    this.renderer.ui.setMuted(this.sound.muted);
  }

  handleToggleAutoplay(): void {
    if (this.autoplayCount > 0) {
      // Currently running — cancel
      this.stopAutoplay();
      return;
    }

    // Cycle to next autoplay step
    // Find the smallest step that hasn't been used yet in this press sequence.
    // For simplicity: just start at first step on first press, cycle on repeated presses.
    // Actual implementation: cycle through AUTOPLAY_STEPS on repeated taps.
    // State: track which step index we're on.
    const stepIdx = (this as unknown as { _autoStepIdx?: number })._autoStepIdx ?? 0;
    const count   = AUTOPLAY_STEPS[stepIdx % AUTOPLAY_STEPS.length];
    (this as unknown as { _autoStepIdx?: number })._autoStepIdx = stepIdx + 1;

    this.autoplayCount = count;
    this.renderer.ui.setAutoplayDisplay(true, this.autoplayCount);

    // Auto-trigger first spin if idle
    if (this.fsm.is('IDLE')) {
      this.handleSpin();
    }
  }

  handleToggleTurbo(): void {
    this.turboMode = !this.turboMode;
    this.renderer.ui.setTurboActive(this.turboMode);
  }

  private stopAutoplay(): void {
    this.autoplayCount = 0;
    (this as unknown as { _autoStepIdx?: number })._autoStepIdx = 0;
    this.renderer.ui.setAutoplayDisplay(false, 0);
  }

  // ---- Core game flow ----

  private async startSpin(): Promise<void> {
    const isFreeSpins = this.freeSpinsRemaining > 0;
    const bet         = this.currentBet;

    if (!isFreeSpins) {
      this.balance -= bet;
    }

    this.lastWin = 0;
    this.renderer.ui.setBalance(this.balance);
    this.renderer.ui.setWin(0);
    this.renderer.ui.setSpinEnabled(false);

    this.fsm.transition('SPINNING');
    this.renderer.reelContainer.startSpin();
    this.sound.startReelSpin();

    let result: SpinResult;
    try {
      result = await this.api.spin({ betAmount: bet });
    } catch (err) {
      this.onSpinError(err);
      return;
    }

    // Apply free spins multiplier
    if (isFreeSpins && result.totalPayout > 0) {
      result = {
        ...result,
        totalPayout: result.totalPayout * FREE_SPINS_MULTIPLIER,
        wins: result.wins.map((w) => ({ ...w, payout: w.payout * FREE_SPINS_MULTIPLIER })),
      };
    }

    this.renderer.reelContainer.receiveResult(result);
    this.renderer.reelContainer.onAllStopped = (r) => this.onReelsStopped(r);
  }

  private onReelsStopped(result: SpinResult): void {
    this.sound.stopReelSpin();

    for (let i = 0; i < 5; i++) {
      this.sound.play('reel_stop');
    }

    this.lastWin  = result.totalPayout;
    this.balance += result.totalPayout;
    this.renderer.ui.setBalance(this.balance);
    this.renderer.ui.setWin(this.lastWin);

    // Record spin in history
    this.renderer.ui.addSpinHistoryEntry({
      bet: this.currentBet,
      win: result.totalPayout,
    });

    const scatterCount = countScatters(result.grid);
    const hasFreeSpin  = scatterCount >= FREE_SPINS_TRIGGER_COUNT;

    if (result.totalPayout > 0) {
      if (result.totalPayout >= this.currentBet * 50) {
        this.sound.play('win_mega');
        this.renderer.ui.showBigWinBanner(result.totalPayout, this.currentBet);
      } else if (result.totalPayout >= this.currentBet * 10) {
        this.sound.play('win_big');
        this.renderer.ui.showBigWinBanner(result.totalPayout, this.currentBet);
      } else {
        this.sound.play('win_small');
      }
    }

    // Cancel autoplay if free spins triggered
    if (hasFreeSpin && this.freeSpinsRemaining === 0 && this.autoplayCount > 0) {
      this.stopAutoplay();
    }

    if (result.wins.length > 0) {
      this.fsm.transition('WIN_PRESENTATION');
      this.renderer.showWins(result, this.currentBet, () => {
        if (hasFreeSpin && this.freeSpinsRemaining === 0) {
          this.triggerFreeSpins();
        } else {
          this.afterWinOrSpin();
        }
      });
    } else if (hasFreeSpin && this.freeSpinsRemaining === 0) {
      this.fsm.transition('WIN_PRESENTATION');
      this.triggerFreeSpins();
    } else {
      this.afterWinOrSpin();
    }
  }

  private triggerFreeSpins(): void {
    this.freeSpinsTotal     = FREE_SPINS_COUNT;
    this.freeSpinsRemaining = FREE_SPINS_COUNT;
    this.sound.play('free_spins_enter');
    this.fsm.transition('FREE_SPINS_TRANSITION');
    this.renderer.ui.showFreeSpinsOverlay(FREE_SPINS_COUNT, FREE_SPINS_MULTIPLIER);

    const origHide = this.renderer.ui.hideFreeSpinsOverlay.bind(this.renderer.ui);
    this.renderer.ui.hideFreeSpinsOverlay = () => {
      origHide();
      this.renderer.ui.hideFreeSpinsOverlay = origHide;
      this.fsm.transition('FREE_SPINS');
      this.continueFreeSpins();
    };
  }

  private continueFreeSpins(): void {
    if (this.freeSpinsRemaining <= 0) {
      this.endFreeSpins();
      return;
    }
    this.freeSpinsRemaining--;
    this.renderer.ui.setSpinText(
      `FS ${this.freeSpinsTotal - this.freeSpinsRemaining}/${this.freeSpinsTotal}`,
      true,
    );
    const delay = this.turboMode ? 200 : 500;
    setTimeout(() => {
      if (this.fsm.is('FREE_SPINS')) {
        this.fsm.transition('SPINNING');
        this.startSpin();
      }
    }, delay);
  }

  private endFreeSpins(): void {
    this.sound.play('free_spins_exit');
    this.fsm.transition('FREE_SPINS_END');
    setTimeout(() => {
      this.fsm.transition('IDLE');
      this.renderer.ui.setSpinEnabled(true);
      this.renderer.ui.setSpinText('GIRAR');
    }, 1000);
  }

  private afterWinOrSpin(): void {
    if (this.freeSpinsRemaining > 0) {
      this.fsm.transition('FREE_SPINS');
      this.continueFreeSpins();
      return;
    }

    if (this.fsm.canTransition('IDLE')) {
      this.fsm.transition('IDLE');
    }
    this.renderer.ui.setSpinEnabled(true);

    // Continue autoplay
    if (this.autoplayCount > 0) {
      this.autoplayCount--;
      this.renderer.ui.setAutoplayDisplay(this.autoplayCount > 0, this.autoplayCount);

      if (this.autoplayCount === 0) {
        this.stopAutoplay();
      } else {
        const delay = this.turboMode ? 300 : 800;
        setTimeout(() => {
          if (this.fsm.is('IDLE')) this.handleSpin();
        }, delay);
      }
    }
  }

  private onSpinError(err: unknown): void {
    console.error('Spin error:', err);
    this.sound.stopReelSpin();
    if (this.fsm.canTransition('IDLE')) this.fsm.transition('IDLE');
    this.balance += this.currentBet; // refund
    this.renderer.ui.setBalance(this.balance);
    this.renderer.ui.setSpinEnabled(true);
    this.renderer.ui.setSpinText('ERRO');
    if (this.autoplayCount > 0) this.stopAutoplay();
    setTimeout(() => this.renderer.ui.setSpinText('GIRAR'), 2000);
  }

  private onStateChange(state: ReturnType<typeof this.fsm.state.valueOf>): void {
    if (state === 'SPINNING') {
      this.renderer.ui.setSpinText('...');
    }
  }
}

function countScatters(grid: number[][]): number {
  let count = 0;
  for (const reel of grid) {
    for (const sym of reel) {
      if (sym === SCATTER_ID) count++;
    }
  }
  return count;
}
