// Game UI — header (balance, bet), footer (spin button, bet controls), free spins overlay.
// All pure PixiJS — no DOM elements.
// Includes animated free-spins overlay (scale-in), spin counter bounce, and button pulse.

import * as PIXI from 'pixi.js';
import {
  GAME_WIDTH, GAME_HEIGHT,
  REEL_AREA_TOP, REEL_AREA_HEIGHT,
  BONUS_TRANSITION_FRAMES, FS_COUNTER_BOUNCE_FRAMES,
} from '../config';

const TEXT_STYLE_LABEL: Partial<PIXI.ITextStyle> = {
  fontFamily: 'Arial',
  fontSize: 12,
  fill: 0xaaaaaa,
  fontWeight: 'bold',
};

const TEXT_STYLE_VALUE: Partial<PIXI.ITextStyle> = {
  fontFamily: 'Arial',
  fontSize: 20,
  fill: 0xffd700,
  fontWeight: 'bold',
  dropShadow: true,
  dropShadowDistance: 1,
  dropShadowColor: 0x000000,
};

const TEXT_STYLE_WIN: Partial<PIXI.ITextStyle> = {
  fontFamily: 'Arial',
  fontSize: 28,
  fill: 0xffd700,
  fontWeight: 'bold',
  stroke: 0x000000,
  strokeThickness: 4,
  dropShadow: true,
  dropShadowDistance: 3,
  dropShadowColor: 0xff6600,
};

export type UICallback = {
  onSpin: () => void;
  onBetUp: () => void;
  onBetDown: () => void;
  onToggleMute: () => void;
};

// Ease-out-back — slight overshoot for a springy feel
function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export class GameUI {
  readonly container: PIXI.Container;

  // Header (assigned in buildHeader)
  private balanceLabel!: PIXI.Text;
  private balanceValue!: PIXI.Text;
  private betLabel!: PIXI.Text;
  private betValue!: PIXI.Text;
  private winLabel!: PIXI.Text;
  private winValue!: PIXI.Text;

  // Footer (assigned in buildFooter)
  private spinButton!: PIXI.Container;
  private spinBg!: PIXI.Graphics;
  private spinText!: PIXI.Text;
  private betDownBtn!: PIXI.Container;
  private betUpBtn!: PIXI.Container;
  private muteBtn!: PIXI.Container;

  // Free spins overlay (assigned in buildFreeSpinsOverlay)
  private freeSpinsOverlay!: PIXI.Container;
  private freeSpinsCountText!: PIXI.Text;

  // Animation state
  private _spinEnabled = true;
  private _muted = false;
  private frame = 0;

  // Free spins overlay scale-in transition
  private overlayAnimFrame = 0;
  private overlayAnimating = false;

  // Spin text / counter bounce
  private counterBounceFrame = 0;

  constructor(private readonly callbacks: UICallback) {
    this.container = new PIXI.Container();
    this.buildHeader();
    this.buildFooter();
    this.buildFreeSpinsOverlay();

  }

  // ---- Build UI ----

  private buildHeader(): void {
    const headerBg = new PIXI.Graphics();
    headerBg.beginFill(0x0a0020, 0.9);
    headerBg.drawRoundedRect(0, 0, GAME_WIDTH, REEL_AREA_TOP - 8, 12);
    headerBg.endFill();
    headerBg.lineStyle(2, 0x440088, 1);
    headerBg.drawRoundedRect(0, 0, GAME_WIDTH, REEL_AREA_TOP - 8, 12);
    this.container.addChild(headerBg);

    // Title
    const title = new PIXI.Text('🎭 CARNAVAL SLOTS', {
      fontFamily: 'Arial',
      fontSize: 22,
      fill: 0xffd700,
      fontWeight: 'bold',
      stroke: 0x440088,
      strokeThickness: 3,
    });
    title.x = GAME_WIDTH / 2 - title.width / 2;
    title.y = 10;
    this.container.addChild(title);

    // Balance panel
    this.balanceLabel = new PIXI.Text('SALDO', TEXT_STYLE_LABEL);
    this.balanceLabel.x = 20;
    this.balanceLabel.y = 50;
    this.container.addChild(this.balanceLabel);

    this.balanceValue = new PIXI.Text('R$ 0.00', TEXT_STYLE_VALUE);
    this.balanceValue.x = 20;
    this.balanceValue.y = 64;
    this.container.addChild(this.balanceValue);

    // Bet panel
    this.betLabel = new PIXI.Text('APOSTA', TEXT_STYLE_LABEL);
    this.betLabel.x = GAME_WIDTH / 2 - 40;
    this.betLabel.y = 50;
    this.container.addChild(this.betLabel);

    this.betValue = new PIXI.Text('R$ 1.00', TEXT_STYLE_VALUE);
    this.betValue.x = GAME_WIDTH / 2 - 40;
    this.betValue.y = 64;
    this.container.addChild(this.betValue);

    // Win panel
    this.winLabel = new PIXI.Text('GANHOS', TEXT_STYLE_LABEL);
    this.winLabel.x = GAME_WIDTH - 130;
    this.winLabel.y = 50;
    this.container.addChild(this.winLabel);

    this.winValue = new PIXI.Text('R$ 0.00', TEXT_STYLE_VALUE);
    this.winValue.x = GAME_WIDTH - 130;
    this.winValue.y = 64;
    this.container.addChild(this.winValue);
  }

  private buildFooter(): void {
    const footerY = REEL_AREA_TOP + REEL_AREA_HEIGHT + 16;
    const footerH = GAME_HEIGHT - footerY - 8;

    const footerBg = new PIXI.Graphics();
    footerBg.beginFill(0x0a0020, 0.9);
    footerBg.drawRoundedRect(0, footerY, GAME_WIDTH, footerH, 12);
    footerBg.endFill();
    footerBg.lineStyle(2, 0x440088, 1);
    footerBg.drawRoundedRect(0, footerY, GAME_WIDTH, footerH, 12);
    this.container.addChild(footerBg);

    const centerY = footerY + footerH / 2;

    // Bet down button
    this.betDownBtn = makeIconButton('−', 0x440088, () => this.callbacks.onBetDown());
    this.betDownBtn.x = GAME_WIDTH / 2 - 140;
    this.betDownBtn.y = centerY - 25;
    this.container.addChild(this.betDownBtn);

    // Bet up button
    this.betUpBtn = makeIconButton('+', 0x440088, () => this.callbacks.onBetUp());
    this.betUpBtn.x = GAME_WIDTH / 2 + 90;
    this.betUpBtn.y = centerY - 25;
    this.container.addChild(this.betUpBtn);

    // SPIN button
    this.spinButton = new PIXI.Container();
    this.spinBg     = new PIXI.Graphics();
    this.spinText   = new PIXI.Text('GIRAR', {
      fontFamily: 'Arial',
      fontSize: 22,
      fill: 0xffffff,
      fontWeight: 'bold',
      stroke: 0x000000,
      strokeThickness: 3,
    });

    this.drawSpinButton(false);
    this.spinText.x = 50 - this.spinText.width  / 2;
    this.spinText.y = 50 - this.spinText.height / 2;
    this.spinButton.addChild(this.spinBg);
    this.spinButton.addChild(this.spinText);
    this.spinButton.x = GAME_WIDTH / 2 - 50;
    this.spinButton.y = centerY - 50;
    this.spinButton.interactive = true;
    this.spinButton.cursor = 'pointer';
    this.spinButton.on('pointerdown', () => {
      if (this._spinEnabled) this.callbacks.onSpin();
    });
    this.container.addChild(this.spinButton);

    // Mute button
    this.muteBtn = makeIconButton('🔊', 0x222244, () => {
      this._muted = !this._muted;
      this.updateMuteIcon();
      this.callbacks.onToggleMute();
    });
    this.muteBtn.x = GAME_WIDTH - 56;
    this.muteBtn.y = centerY - 25;
    this.container.addChild(this.muteBtn);
  }

  private drawSpinButton(spinning: boolean): void {
    const g      = this.spinBg;
    const color  = spinning ? 0x880000 : 0xcc0000;
    const border = spinning ? 0x440000 : 0xff4444;
    g.clear();
    g.beginFill(border, 0.4);
    g.drawCircle(50, 50, 56);
    g.endFill();
    g.beginFill(color);
    g.lineStyle(3, border, 1);
    g.drawCircle(50, 50, 50);
    g.endFill();
    g.lineStyle(2, 0xffffff, 0.15);
    g.drawCircle(50, 50, 40);
  }

  private buildFreeSpinsOverlay(): void {
    this.freeSpinsOverlay = new PIXI.Container();
    this.freeSpinsOverlay.visible = false;

    // Set pivot to centre so scale animates from centre outward
    this.freeSpinsOverlay.pivot.set(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    this.freeSpinsOverlay.position.set(GAME_WIDTH / 2, GAME_HEIGHT / 2);

    const bg = new PIXI.Graphics();
    bg.beginFill(0x000000, 0.85);
    bg.drawRect(-GAME_WIDTH / 2, -GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT);
    bg.endFill();
    this.freeSpinsOverlay.addChild(bg);

    const titleText = new PIXI.Text('🎉 RODADAS GRÁTIS! 🎉', {
      fontFamily: 'Arial',
      fontSize: 36,
      fill: 0xffd700,
      fontWeight: 'bold',
      stroke: 0x000000,
      strokeThickness: 5,
      align: 'center',
    });
    titleText.x = -titleText.width  / 2;
    titleText.y = -80;
    this.freeSpinsOverlay.addChild(titleText);

    this.freeSpinsCountText = new PIXI.Text('10 rodadas × 3x', {
      fontFamily: 'Arial',
      fontSize: 28,
      fill: 0xffffff,
      fontWeight: 'bold',
      align: 'center',
    });
    this.freeSpinsCountText.x = -this.freeSpinsCountText.width / 2;
    this.freeSpinsCountText.y = -20;
    this.freeSpinsOverlay.addChild(this.freeSpinsCountText);

    const tapText = new PIXI.Text('Toque para continuar', {
      fontFamily: 'Arial',
      fontSize: 18,
      fill: 0xaaaaaa,
      align: 'center',
    });
    tapText.x = -tapText.width / 2;
    tapText.y = 40;
    this.freeSpinsOverlay.addChild(tapText);

    this.freeSpinsOverlay.interactive = true;
    this.freeSpinsOverlay.on('pointerdown', () => this.hideFreeSpinsOverlay());

    this.container.addChild(this.freeSpinsOverlay);
  }

  // ---- Update loop (called every frame from GameRenderer) ----

  update(): void {
    this.frame++;

    // Spin button pulse while disabled (spinning)
    if (!this._spinEnabled) {
      const pulse = (Math.sin(this.frame * 0.14) + 1) / 2;
      this.spinButton.scale.set(0.93 + pulse * 0.07);
    } else if (this.spinButton.scale.x !== 1) {
      this.spinButton.scale.set(1);
    }

    // Free spins overlay scale-in animation
    if (this.overlayAnimating) {
      this.overlayAnimFrame++;
      const progress = Math.min(1, this.overlayAnimFrame / BONUS_TRANSITION_FRAMES);
      const eased    = easeOutBack(progress);
      const scale    = 0.25 + eased * 0.75;
      this.freeSpinsOverlay.scale.set(scale);
      this.freeSpinsOverlay.alpha = Math.min(1, progress * 2);
      if (progress >= 1) this.overlayAnimating = false;
    }

    // Spin text / counter bounce
    if (this.counterBounceFrame > 0) {
      const t       = 1 - this.counterBounceFrame / FS_COUNTER_BOUNCE_FRAMES;
      const bounce  = Math.sin(t * Math.PI) * 0.35;
      this.spinText.scale.set(1 + bounce);
      this.counterBounceFrame--;
    } else if (this.spinText.scale.x !== 1) {
      this.spinText.scale.set(1);
    }
  }

  // ---- Public API ----

  setBalance(amount: number): void {
    this.balanceValue.text = `R$ ${amount.toFixed(2)}`;
  }

  setBet(amount: number): void {
    this.betValue.text = `R$ ${amount.toFixed(2)}`;
  }

  setWin(amount: number): void {
    this.winValue.text = amount > 0 ? `R$ ${amount.toFixed(2)}` : 'R$ 0.00';
  }

  setSpinEnabled(enabled: boolean): void {
    this._spinEnabled = enabled;
    this.drawSpinButton(!enabled);
    this.spinButton.alpha = enabled ? 1 : 0.7;
    this.spinText.text    = enabled ? 'GIRAR' : '...';
    this.spinText.x       = 50 - this.spinText.width  / 2;
    this.spinText.y       = 50 - this.spinText.height / 2;
  }

  /**
   * Update spin button text, optionally playing a bounce animation.
   * @param bounce  If true, the text will pop/scale to draw the player's attention.
   */
  setSpinText(text: string, bounce = false): void {
    this.spinText.text = text;
    this.spinText.x    = 50 - this.spinText.width  / 2;
    this.spinText.y    = 50 - this.spinText.height / 2;
    if (bounce) this.counterBounceFrame = FS_COUNTER_BOUNCE_FRAMES;
  }

  showFreeSpinsOverlay(count: number, multiplier: number): void {
    this.freeSpinsCountText.text = `${count} rodadas × ${multiplier}x`;
    this.freeSpinsCountText.x    = -this.freeSpinsCountText.width / 2;
    this.freeSpinsOverlay.visible = true;
    this.freeSpinsOverlay.scale.set(0.25);
    this.freeSpinsOverlay.alpha = 0;
    this.overlayAnimating  = true;
    this.overlayAnimFrame  = 0;
  }

  hideFreeSpinsOverlay(): void {
    this.freeSpinsOverlay.visible = false;
    this.overlayAnimating = false;
  }

  showBigWinBanner(amount: number): void {
    const existing = this.container.getChildByName('bigWinBanner');
    if (existing) this.container.removeChild(existing);

    const banner = new PIXI.Container();
    banner.name = 'bigWinBanner';

    const bg = new PIXI.Graphics();
    bg.beginFill(0x000000, 0.7);
    bg.drawRect(0, GAME_HEIGHT * 0.3, GAME_WIDTH, 120);
    bg.endFill();
    banner.addChild(bg);

    const label = amount >= 500 ? '💎 MEGA WIN! 💎'
                : amount >= 100 ? '🏆 BIG WIN! 🏆'
                : '✨ WIN!';
    const labelText = new PIXI.Text(label, { ...TEXT_STYLE_WIN, fontSize: 36 });
    labelText.x = GAME_WIDTH / 2 - labelText.width / 2;
    labelText.y = GAME_HEIGHT * 0.3 + 10;
    banner.addChild(labelText);

    const amountText = new PIXI.Text(`R$ ${amount.toFixed(2)}`, { ...TEXT_STYLE_WIN, fontSize: 44 });
    amountText.x = GAME_WIDTH / 2 - amountText.width / 2;
    amountText.y = GAME_HEIGHT * 0.3 + 60;
    banner.addChild(amountText);

    this.container.addChild(banner);

    setTimeout(() => {
      if (this.container.getChildByName('bigWinBanner')) {
        this.container.removeChild(banner);
      }
    }, 3000);
  }

  private updateMuteIcon(): void {
    const label = this.muteBtn.getChildAt(1) as PIXI.Text;
    label.text  = this._muted ? '🔇' : '🔊';
  }
}

function makeIconButton(icon: string, bgColor: number, onClick: () => void): PIXI.Container {
  const btn = new PIXI.Container();

  const bg = new PIXI.Graphics();
  bg.beginFill(bgColor, 0.8);
  bg.lineStyle(2, 0x8844cc, 1);
  bg.drawRoundedRect(0, 0, 50, 50, 10);
  bg.endFill();
  btn.addChild(bg);

  const text = new PIXI.Text(icon, {
    fontFamily: 'Arial',
    fontSize: 22,
    fill: 0xffffff,
    fontWeight: 'bold',
  });
  text.x = 25 - text.width  / 2;
  text.y = 25 - text.height / 2;
  btn.addChild(text);

  btn.interactive = true;
  btn.cursor      = 'pointer';
  btn.on('pointerdown', onClick);
  btn.on('pointerover', () => { bg.alpha = 1;   });
  btn.on('pointerout',  () => { bg.alpha = 0.8; });

  return btn;
}
