// Win effects — payline overlays, win amount counters, particle celebration
// All rendering via PixiJS Graphics + particles

import * as PIXI from 'pixi.js';
import {
  PAYLINES, SYMBOLS, REEL_COUNT, VISIBLE_ROWS,
  SYMBOL_WIDTH, SYMBOL_HEIGHT, SYMBOL_STRIDE,
  REEL_GAP, REEL_INNER_PAD, WIN_FLASH_COUNT, WIN_FLASH_DURATION,
} from '../config';
import type { SpinResult, WinEntry } from '../types';

const CELL_W = SYMBOL_WIDTH;
const CELL_H = SYMBOL_HEIGHT;

function cellX(reel: number): number {
  return REEL_INNER_PAD + reel * (CELL_W + REEL_GAP);
}
function cellY(row: number): number {
  return REEL_INNER_PAD + row * SYMBOL_STRIDE;
}

// ---- Particle ----

interface Particle {
  x: number; y: number;
  vx: number; vy: number;
  life: number;
  maxLife: number;
  color: number;
  size: number;
  rotation: number;
  vRotation: number;
}

export class WinEffects {
  readonly container: PIXI.Container;
  private overlayLayer: PIXI.Graphics;
  private particleLayer: PIXI.Graphics;
  private winTextContainer: PIXI.Container;

  private particles: Particle[] = [];
  private activeWins: WinEntry[] = [];
  private flashFrame = 0;
  private flashCycle = 0;
  private currentWinIndex = 0;
  private displayFrames = 0;
  private totalFrames = 0;

  onComplete: (() => void) | null = null;

  constructor() {
    this.container = new PIXI.Container();
    this.container.visible = false;

    this.overlayLayer     = new PIXI.Graphics();
    this.particleLayer    = new PIXI.Graphics();
    this.winTextContainer = new PIXI.Container();

    this.container.addChild(this.overlayLayer);
    this.container.addChild(this.particleLayer);
    this.container.addChild(this.winTextContainer);
  }

  show(result: SpinResult, totalFrames: number): void {
    if (result.wins.length === 0) {
      this.onComplete?.();
      return;
    }
    this.activeWins      = result.wins.filter((w) => w.paylineId >= 0); // exclude scatter
    this.flashFrame      = 0;
    this.flashCycle      = 0;
    this.currentWinIndex = 0;
    this.totalFrames     = totalFrames;
    this.displayFrames   = 0;
    this.container.visible = true;
    this.spawnCelebrationParticles(result.totalPayout);
  }

  hide(): void {
    this.container.visible = false;
    this.particles = [];
    this.activeWins = [];
    this.overlayLayer.clear();
    this.particleLayer.clear();
    this.winTextContainer.removeChildren();
  }

  update(): void {
    if (!this.container.visible) return;

    this.displayFrames++;
    if (this.displayFrames >= this.totalFrames) {
      this.hide();
      this.onComplete?.();
      return;
    }

    // Cycle through wins
    const frameCycleLen = WIN_FLASH_DURATION * WIN_FLASH_COUNT;
    const frameInCycle  = this.displayFrames % Math.max(1, frameCycleLen);

    if (frameInCycle === 0 && this.displayFrames > 0 && this.activeWins.length > 1) {
      this.currentWinIndex = (this.currentWinIndex + 1) % this.activeWins.length;
    }

    this.overlayLayer.clear();
    this.winTextContainer.removeChildren();

    if (this.activeWins.length > 0) {
      const flashOn = Math.floor(this.displayFrames / (WIN_FLASH_DURATION / 2)) % 2 === 0;
      const win     = this.activeWins[this.currentWinIndex];
      if (win && flashOn) this.drawPayline(win);
    }

    this.updateParticles();
  }

  private drawPayline(win: WinEntry): void {
    const payline = PAYLINES.find((p) => p.id === win.paylineId);
    if (!payline) return;

    const g = this.overlayLayer;

    // Draw connecting line through win cells
    const points: { x: number; y: number }[] = [];
    for (let reel = 0; reel < win.count; reel++) {
      const row = payline.rows[reel];
      points.push({
        x: cellX(reel) + CELL_W / 2,
        y: cellY(row) + CELL_H / 2,
      });
    }

    // Line
    g.lineStyle(4, payline.color, 0.9);
    g.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      g.lineTo(points[i].x, points[i].y);
    }

    // Cell highlights
    for (let reel = 0; reel < win.count; reel++) {
      const row = payline.rows[reel];
      g.lineStyle(3, payline.color, 1);
      g.beginFill(payline.color, 0.25);
      g.drawRoundedRect(cellX(reel) + 2, cellY(row) + 2, CELL_W - 4, CELL_H - 4, 10);
      g.endFill();
    }

    // Payout label
    const label = new PIXI.Text(`+${win.payout.toFixed(2)}`, {
      fontFamily: 'Arial',
      fontWeight: 'bold',
      fontSize: 20,
      fill: 0xffd700,
      stroke: 0x000000,
      strokeThickness: 4,
      dropShadow: true,
      dropShadowDistance: 2,
      dropShadowColor: 0x000000,
    });
    const midReel = Math.floor(win.count / 2);
    label.x = cellX(midReel) + CELL_W / 2 - label.width / 2;
    label.y = cellY(payline.rows[midReel]) - 28;
    this.winTextContainer.addChild(label);
  }

  private spawnCelebrationParticles(totalPayout: number): void {
    const count = Math.min(200, Math.max(30, Math.floor(totalPayout * 5)));
    const stageW = REEL_COUNT * (CELL_W + REEL_GAP) + REEL_INNER_PAD * 2;
    const stageH = VISIBLE_ROWS * SYMBOL_STRIDE + REEL_INNER_PAD * 2;

    const colors = [0xffd700, 0xff6b00, 0xff00cc, 0x00ffcc, 0x00aaff, 0xffffff];

    for (let i = 0; i < count; i++) {
      const color = colors[Math.floor(Math.random() * colors.length)];
      this.particles.push({
        x:         Math.random() * stageW,
        y:         stageH / 2 + Math.random() * stageH * 0.3,
        vx:        (Math.random() - 0.5) * 4,
        vy:        -(2 + Math.random() * 6),
        life:      0,
        maxLife:   60 + Math.floor(Math.random() * 60),
        color,
        size:      3 + Math.random() * 5,
        rotation:  Math.random() * Math.PI * 2,
        vRotation: (Math.random() - 0.5) * 0.3,
      });
    }
  }

  private updateParticles(): void {
    const g = this.particleLayer;
    g.clear();

    this.particles = this.particles.filter((p) => p.life < p.maxLife);

    for (const p of this.particles) {
      p.life++;
      p.x  += p.vx;
      p.y  += p.vy;
      p.vy += 0.18; // gravity
      p.vx *= 0.99;
      p.rotation += p.vRotation;

      const alpha = 1 - p.life / p.maxLife;
      g.beginFill(p.color, alpha * 0.9);

      // Rotate and draw
      const cos = Math.cos(p.rotation);
      const sin = Math.sin(p.rotation);
      const s   = p.size;
      g.drawPolygon([
        p.x + cos * s,        p.y + sin * s,
        p.x - sin * s * 0.5,  p.y + cos * s * 0.5,
        p.x - cos * s,        p.y - sin * s,
        p.x + sin * s * 0.5,  p.y - cos * s * 0.5,
      ]);
      g.endFill();
    }
  }
}
