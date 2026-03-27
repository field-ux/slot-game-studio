// ReelContainer — manages all 5 reels, orchestrates spin/stop sequence

import * as PIXI from 'pixi.js';
import { Reel } from './Reel';
import {
  REEL_COUNT, REEL_STRIPS, SYMBOL_WIDTH, SYMBOL_HEIGHT, SYMBOL_STRIDE,
  VISIBLE_ROWS, REEL_GAP, SPIN_MIN_DURATION, REEL_STOP_DELAY,
  REEL_INNER_PAD, REEL_AREA_HEIGHT,
} from '../config';
import type { AssetLoader } from '../assets/AssetLoader';
import type { SpinResult } from '../types';

export class ReelContainer {
  readonly container: PIXI.Container;
  private reels: Reel[] = [];
  private background: PIXI.Graphics;
  private masks: PIXI.Graphics[] = [];

  private pendingResult: SpinResult | null = null;
  private stoppedCount = 0;
  private spinning = false;

  onAllStopped: ((result: SpinResult) => void) | null = null;

  constructor(private readonly assets: AssetLoader) {
    this.container = new PIXI.Container();

    // Dark background panel
    this.background = new PIXI.Graphics();
    this.background.beginFill(0x0a0020, 0.95);
    this.background.lineStyle(3, 0x6600cc, 1);
    const totalWidth  = REEL_COUNT * SYMBOL_WIDTH + (REEL_COUNT - 1) * REEL_GAP + REEL_INNER_PAD * 2;
    const totalHeight = REEL_AREA_HEIGHT;
    this.background.drawRoundedRect(0, 0, totalWidth, totalHeight, 16);
    this.background.endFill();
    this.container.addChild(this.background);

    // Create reels
    for (let r = 0; r < REEL_COUNT; r++) {
      const x = REEL_INNER_PAD + r * (SYMBOL_WIDTH + REEL_GAP);
      const reel = new Reel(REEL_STRIPS[r], assets, x);
      reel.container.y = REEL_INNER_PAD;
      reel.getMask().x = x;
      reel.getMask().y = REEL_INNER_PAD;
      this.container.addChild(reel.getMask());
      this.container.addChild(reel.container);
      this.reels.push(reel);
    }
  }

  /** Returns the symbol grid currently visible: grid[reel][row] */
  getVisibleGrid(): number[][] {
    return this.reels.map((r) => r.getVisibleSymbols());
  }

  startSpin(): void {
    if (this.spinning) return;
    this.spinning     = true;
    this.stoppedCount = 0;
    this.pendingResult = null;

    this.reels.forEach((reel) => reel.resetHighlight());

    for (let i = 0; i < REEL_COUNT; i++) {
      const extra = i * REEL_STOP_DELAY; // stagger start for feel
      this.reels[i].spin(SPIN_MIN_DURATION + extra);
    }
  }

  receiveResult(result: SpinResult): void {
    this.pendingResult = result;

    // Flag the last reel for anticipation when there are wins — dramatic build-up
    if (result.wins.length > 0) {
      this.reels[REEL_COUNT - 1].setAnticipate(true);
    }

    for (let i = 0; i < REEL_COUNT; i++) {
      // grid[reel] row 0 = top visible symbol → corresponds to strip stop position
      // We need to find a strip index where strip[idx] === grid[reel][0]
      const targetSymbol = result.grid[i][0];
      const strip = REEL_STRIPS[i];
      const stopIndex = findNearestStopIndex(strip, targetSymbol);

      // Stagger stop: each reel stops REEL_STOP_DELAY frames after the previous
      setTimeout(() => {
        this.reels[i].stop(stopIndex);
        this.reels[i].onStopped = () => this.onReelStopped(i, result);
      }, i * (REEL_STOP_DELAY * (1000 / 60)));
    }
  }

  private onReelStopped(reelIndex: number, result: SpinResult): void {
    this.stoppedCount++;
    if (this.stoppedCount === REEL_COUNT) {
      this.spinning = false;
      this.onAllStopped?.(result);
    }
  }

  /** Highlight specific reels during win display */
  highlightReels(activeReelIndices: Set<number>): void {
    for (let i = 0; i < REEL_COUNT; i++) {
      this.reels[i].setHighlight(activeReelIndices.has(i));
    }
  }

  resetHighlights(): void {
    this.reels.forEach((r) => r.resetHighlight());
  }

  update(): void {
    for (const reel of this.reels) {
      reel.update();
    }
  }

  get isSpinning(): boolean {
    return this.spinning;
  }
}

function findNearestStopIndex(strip: number[], targetSymbol: number): number {
  // Find all indices of targetSymbol in strip, return first found
  for (let i = 0; i < strip.length; i++) {
    if (strip[i] === targetSymbol) return i;
  }
  // Fallback: any index
  return 0;
}
