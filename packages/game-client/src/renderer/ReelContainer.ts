// ReelContainer — manages all 5 reels, orchestrates spin/stop sequence
// Futuristic holographic octagonal frame with animated neon border and corner accents

import * as PIXI from 'pixi.js';
import { Reel } from './Reel';
import {
  REEL_COUNT, REEL_STRIPS, SYMBOL_WIDTH, SYMBOL_HEIGHT, SYMBOL_STRIDE,
  VISIBLE_ROWS, REEL_GAP, SPIN_MIN_DURATION, REEL_STOP_DELAY,
  REEL_INNER_PAD, REEL_AREA_HEIGHT,
} from '../config';
import type { AssetLoader } from '../assets/AssetLoader';
import type { SpinResult } from '../types';

// ---- Frame constants ----
const CORNER_CUT     = 20;
const NEON_CYAN      = 0x00ffcc;
const NEON_VIOLET    = 0xaa00ff;
const CYCLE_HALF     = 180;   // frames per half-cycle (3 s at 60 fps)
const CORNER_SQ_SIZE = 8;
const CORNER_RING_R  = 12;

function lerpColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 0xff, ag = (a >> 8) & 0xff, ab = a & 0xff;
  const br = (b >> 16) & 0xff, bg = (b >> 8) & 0xff, bb = b & 0xff;
  return (
    (Math.round(ar + (br - ar) * t) << 16) |
    (Math.round(ag + (bg - ag) * t) <<  8) |
     Math.round(ab + (bb - ab) * t)
  );
}

function octagonPts(x: number, y: number, w: number, h: number, c: number): number[] {
  return [
    x + c, y,          x + w - c, y,
    x + w, y + c,      x + w, y + h - c,
    x + w - c, y + h,  x + c, y + h,
    x, y + h - c,      x, y + c,
  ];
}

export class ReelContainer {
  readonly container: PIXI.Container;
  private reels: Reel[] = [];
  private background: PIXI.Graphics;
  private masks: PIXI.Graphics[] = [];

  // Holographic frame layers
  private frameGlow:   PIXI.Graphics;
  private frameBorder: PIXI.Graphics;
  private cornerRings: PIXI.Graphics[] = [];
  private animFrame = 0;

  private readonly tw: number;
  private readonly th: number;
  private readonly cornerPos: { x: number; y: number }[];

  private pendingResult: SpinResult | null = null;
  private stoppedCount = 0;
  private spinning = false;

  onAllStopped: ((result: SpinResult) => void) | null = null;

  constructor(private readonly assets: AssetLoader) {
    this.container = new PIXI.Container();

    this.tw = REEL_COUNT * SYMBOL_WIDTH + (REEL_COUNT - 1) * REEL_GAP + REEL_INNER_PAD * 2;
    this.th = REEL_AREA_HEIGHT;

    this.cornerPos = [
      { x: CORNER_CUT * 0.5, y: CORNER_CUT * 0.5 },
      { x: this.tw - CORNER_CUT * 0.5, y: CORNER_CUT * 0.5 },
      { x: this.tw - CORNER_CUT * 0.5, y: this.th - CORNER_CUT * 0.5 },
      { x: CORNER_CUT * 0.5, y: this.th - CORNER_CUT * 0.5 },
    ];

    // 1. Dark octagonal background fill
    this.background = new PIXI.Graphics();
    this.background.beginFill(0x0a0020, 0.95);
    this.background.drawPolygon(octagonPts(0, 0, this.tw, this.th, CORNER_CUT));
    this.background.endFill();
    this.container.addChild(this.background);

    // 2. Create reels — pass reel index for alternating skew
    for (let r = 0; r < REEL_COUNT; r++) {
      const x = REEL_INNER_PAD + r * (SYMBOL_WIDTH + REEL_GAP);
      const reel = new Reel(REEL_STRIPS[r], assets, x, r);
      reel.container.y = REEL_INNER_PAD;
      reel.getMask().x = x;
      reel.getMask().y = REEL_INNER_PAD;
      this.container.addChild(reel.getMask());
      this.container.addChild(reel.container);
      this.reels.push(reel);
    }

    // 3. Outer glow frame (on top of reels for framing effect)
    this.frameGlow = new PIXI.Graphics();
    this.container.addChild(this.frameGlow);

    // 4. Main neon border
    this.frameBorder = new PIXI.Graphics();
    this.container.addChild(this.frameBorder);

    // 5. Corner accents — bright squares + pulsing rings
    for (const pos of this.cornerPos) {
      const sq = new PIXI.Graphics();
      sq.beginFill(0xffffff);
      sq.drawRect(
        pos.x - CORNER_SQ_SIZE / 2, pos.y - CORNER_SQ_SIZE / 2,
        CORNER_SQ_SIZE, CORNER_SQ_SIZE,
      );
      sq.endFill();
      this.container.addChild(sq);

      const ring = new PIXI.Graphics();
      this.container.addChild(ring);
      this.cornerRings.push(ring);
    }

    // Initial draw at cyan
    this.drawFrame(NEON_CYAN);
    this.drawCornerRings(NEON_CYAN, 0);
  }

  // ---- Frame drawing helpers ----

  private drawFrame(color: number): void {
    // Outer glow — slightly larger polygon, 6 px stroke, 40 % alpha
    this.frameGlow.clear();
    this.frameGlow.lineStyle(6, color, 0.4);
    this.frameGlow.drawPolygon(
      octagonPts(-3, -3, this.tw + 6, this.th + 6, CORNER_CUT + 3),
    );

    // Main border — 2 px stroke, full alpha
    this.frameBorder.clear();
    this.frameBorder.lineStyle(2, color, 1);
    this.frameBorder.drawPolygon(
      octagonPts(0, 0, this.tw, this.th, CORNER_CUT),
    );
  }

  private drawCornerRings(color: number, frame: number): void {
    for (let i = 0; i < 4; i++) {
      const pos   = this.cornerPos[i];
      const phase = (frame + i * 45) * 0.05;           // different phase per corner
      const alpha = 0.3 + (Math.sin(phase) + 1) * 0.25; // 0.3 → 0.8

      const ring = this.cornerRings[i];
      ring.clear();
      ring.lineStyle(2, color, alpha);
      ring.drawCircle(pos.x, pos.y, CORNER_RING_R);
    }
  }

  // ---- Public grid / spin API ----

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
      const extra = i * REEL_STOP_DELAY;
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
      const targetSymbol = result.grid[i][0];
      const strip = REEL_STRIPS[i];
      const stopIndex = findNearestStopIndex(strip, targetSymbol);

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

  // ---- Render loop ----

  update(): void {
    this.animFrame++;

    // Neon border colour cycle: cyan → violet → cyan every 360 frames (6 s)
    const phase = this.animFrame % (CYCLE_HALF * 2);
    const t = phase < CYCLE_HALF
      ? phase / CYCLE_HALF
      : (CYCLE_HALF * 2 - phase) / CYCLE_HALF;
    const color = lerpColor(NEON_CYAN, NEON_VIOLET, t);

    this.drawFrame(color);
    this.drawCornerRings(color, this.animFrame);

    for (const reel of this.reels) {
      reel.update();
    }
  }

  get isSpinning(): boolean {
    return this.spinning;
  }
}

function findNearestStopIndex(strip: number[], targetSymbol: number): number {
  for (let i = 0; i < strip.length; i++) {
    if (strip[i] === targetSymbol) return i;
  }
  return 0;
}
