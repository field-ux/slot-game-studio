// Win effects — payline overlays, win amount counters, particle celebration.
// Supports four win celebration tiers based on payout-to-bet ratio:
//   small   (<10× bet)  — sparkle particles + payline flash
//   medium  (≥10× bet)  — + coin shower
//   big     (≥50× bet)  — + large particle burst
//   mega    (≥100× bet) — + rainbow flood from top

import * as PIXI from 'pixi.js';
import {
  PAYLINES, REEL_COUNT, VISIBLE_ROWS,
  SYMBOL_WIDTH, SYMBOL_HEIGHT, SYMBOL_STRIDE,
  REEL_GAP, REEL_INNER_PAD, WIN_FLASH_COUNT, WIN_FLASH_DURATION,
  WIN_TIER_MEDIUM, WIN_TIER_BIG, WIN_TIER_MEGA,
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

// ---- Particle types ----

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

interface CoinParticle {
  x: number; y: number;
  vx: number; vy: number;
  radius: number;
  alpha: number;
  life: number;
  maxLife: number;
}

type WinTier = 'small' | 'medium' | 'big' | 'mega';

export class WinEffects {
  readonly container: PIXI.Container;
  private overlayLayer: PIXI.Graphics;
  private particleLayer: PIXI.Graphics;
  private coinLayer: PIXI.Graphics;
  private winTextContainer: PIXI.Container;

  private particles: Particle[] = [];
  private coinParticles: CoinParticle[] = [];
  private activeWins: WinEntry[] = [];
  private flashFrame = 0;
  private flashCycle = 0;
  private currentWinIndex = 0;
  private displayFrames = 0;
  private totalFrames = 0;
  private tier: WinTier = 'small';

  private readonly stageW: number;
  private readonly stageH: number;

  onComplete: (() => void) | null = null;

  constructor() {
    this.stageW = REEL_COUNT * (CELL_W + REEL_GAP) + REEL_INNER_PAD * 2;
    this.stageH = VISIBLE_ROWS * SYMBOL_STRIDE + REEL_INNER_PAD * 2;

    this.container = new PIXI.Container();
    this.container.visible = false;

    this.overlayLayer     = new PIXI.Graphics();
    this.particleLayer    = new PIXI.Graphics();
    this.coinLayer        = new PIXI.Graphics();
    this.winTextContainer = new PIXI.Container();

    this.container.addChild(this.overlayLayer);
    this.container.addChild(this.coinLayer);
    this.container.addChild(this.particleLayer);
    this.container.addChild(this.winTextContainer);
  }

  /**
   * Show win effects.
   * @param result      Full spin result.
   * @param totalFrames How many frames to display (then auto-hides).
   * @param betAmount   Current bet — used to determine the celebration tier.
   */
  show(result: SpinResult, totalFrames: number, betAmount = 1): void {
    if (result.wins.length === 0) {
      this.onComplete?.();
      return;
    }

    // Determine tier
    const ratio = betAmount > 0 ? result.totalPayout / betAmount : 0;
    this.tier = ratio >= WIN_TIER_MEGA   ? 'mega'
              : ratio >= WIN_TIER_BIG    ? 'big'
              : ratio >= WIN_TIER_MEDIUM ? 'medium'
              : 'small';

    this.activeWins      = result.wins.filter((w) => w.paylineId >= 0);
    this.flashFrame      = 0;
    this.flashCycle      = 0;
    this.currentWinIndex = 0;
    this.totalFrames     = totalFrames;
    this.displayFrames   = 0;
    this.particles       = [];
    this.coinParticles   = [];
    this.container.visible = true;

    this.spawnCelebrationParticles(result.totalPayout);

    if (this.tier === 'medium' || this.tier === 'big' || this.tier === 'mega') {
      this.spawnCoinShower();
    }
    if (this.tier === 'mega') {
      this.spawnMegaFlood();
    }
  }

  hide(): void {
    this.container.visible = false;
    this.particles     = [];
    this.coinParticles = [];
    this.activeWins    = [];
    this.overlayLayer.clear();
    this.particleLayer.clear();
    this.coinLayer.clear();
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
    this.updateCoinParticles();
  }

  // ---- Payline rendering ----

  private drawPayline(win: WinEntry): void {
    const payline = PAYLINES.find((p) => p.id === win.paylineId);
    if (!payline) return;

    const g = this.overlayLayer;

    const points: { x: number; y: number }[] = [];
    for (let reel = 0; reel < win.count; reel++) {
      const row = payline.rows[reel];
      points.push({
        x: cellX(reel) + CELL_W / 2,
        y: cellY(row)  + CELL_H / 2,
      });
    }

    // Connecting line with glow
    g.lineStyle(6, payline.color, 0.35);
    g.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);

    g.lineStyle(3, payline.color, 0.9);
    g.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);

    // Cell highlights with pulse
    const pulse = (Math.sin(this.displayFrames * 0.2) + 1) / 2;
    for (let reel = 0; reel < win.count; reel++) {
      const row = payline.rows[reel];
      g.lineStyle(3, payline.color, 1);
      g.beginFill(payline.color, 0.18 + pulse * 0.15);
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

  // ---- Particle spawning ----

  private spawnCelebrationParticles(totalPayout: number): void {
    // Scale base count with tier
    const baseCount = this.tier === 'mega' ? 200
                    : this.tier === 'big'  ? 150
                    : this.tier === 'medium' ? 80
                    : Math.min(80, Math.max(30, Math.floor(totalPayout * 5)));

    const colors = [0xffd700, 0xff6b00, 0xff00cc, 0x00ffcc, 0x00aaff, 0xffffff];

    for (let i = 0; i < baseCount; i++) {
      const color = colors[Math.floor(Math.random() * colors.length)];
      this.particles.push({
        x:         Math.random() * this.stageW,
        y:         this.stageH / 2 + Math.random() * this.stageH * 0.3,
        vx:        (Math.random() - 0.5) * (this.tier === 'mega' ? 6 : 4),
        vy:        -(2 + Math.random() * (this.tier === 'big' || this.tier === 'mega' ? 10 : 6)),
        life:      0,
        maxLife:   60 + Math.floor(Math.random() * 60),
        color,
        size:      (this.tier === 'mega' ? 5 : 3) + Math.random() * 5,
        rotation:  Math.random() * Math.PI * 2,
        vRotation: (Math.random() - 0.5) * 0.3,
      });
    }
  }

  /** Gold coin shower for medium / big / mega tiers. */
  private spawnCoinShower(): void {
    const count = this.tier === 'mega' ? 90 : this.tier === 'big' ? 70 : 50;
    for (let i = 0; i < count; i++) {
      this.coinParticles.push({
        x:       Math.random() * this.stageW,
        y:       -20 - Math.random() * this.stageH * 0.6,
        vx:      (Math.random() - 0.5) * 2,
        vy:      2.5 + Math.random() * 3,
        radius:  5 + Math.random() * 6,
        alpha:   0.7 + Math.random() * 0.3,
        life:    0,
        maxLife: 90 + Math.floor(Math.random() * 60),
      });
    }
  }

  /** Rainbow flood for mega tier — particles burst from multiple origin points. */
  private spawnMegaFlood(): void {
    const rainbow = [0xff0000, 0xff6600, 0xffff00, 0x00ff00, 0x00ffff, 0x0066ff, 0xff00ff, 0xffffff];
    const origins = [
      { x: 0,              y: 0 },
      { x: this.stageW,    y: 0 },
      { x: this.stageW / 2, y: 0 },
    ];

    for (const origin of origins) {
      for (let i = 0; i < 60; i++) {
        const speed = 3 + Math.random() * 5;
        const angle = (Math.random() - 0.5) * Math.PI * 0.8 + Math.PI / 2; // downward fan
        this.particles.push({
          x:         origin.x + (Math.random() - 0.5) * 40,
          y:         origin.y - 10,
          vx:        Math.cos(angle) * speed,
          vy:        Math.sin(angle) * speed,
          life:      0,
          maxLife:   80 + Math.floor(Math.random() * 60),
          color:     rainbow[Math.floor(Math.random() * rainbow.length)],
          size:      4 + Math.random() * 6,
          rotation:  Math.random() * Math.PI * 2,
          vRotation: (Math.random() - 0.5) * 0.3,
        });
      }
    }
  }

  // ---- Particle update / draw ----

  private updateParticles(): void {
    const g = this.particleLayer;
    g.clear();

    this.particles = this.particles.filter((p) => p.life < p.maxLife);

    for (const p of this.particles) {
      p.life++;
      p.x  += p.vx;
      p.y  += p.vy;
      p.vy += 0.18;
      p.vx *= 0.99;
      p.rotation += p.vRotation;

      const alpha = 1 - p.life / p.maxLife;
      g.beginFill(p.color, alpha * 0.9);

      const cos = Math.cos(p.rotation);
      const sin = Math.sin(p.rotation);
      const s   = p.size;
      g.drawPolygon([
        p.x + cos * s,         p.y + sin * s,
        p.x - sin * s * 0.5,   p.y + cos * s * 0.5,
        p.x - cos * s,         p.y - sin * s,
        p.x + sin * s * 0.5,   p.y - cos * s * 0.5,
      ]);
      g.endFill();
    }
  }

  private updateCoinParticles(): void {
    const g = this.coinLayer;
    g.clear();

    this.coinParticles = this.coinParticles.filter((p) => p.life < p.maxLife);

    for (const p of this.coinParticles) {
      p.life++;
      p.x  += p.vx;
      p.y  += p.vy;
      p.vy += 0.1;

      const lifeRatio = p.life / p.maxLife;
      const alpha = p.alpha * (lifeRatio < 0.8 ? 1 : 1 - (lifeRatio - 0.8) / 0.2);

      // Gold coin disc
      g.beginFill(0xffd700, alpha);
      g.lineStyle(1, 0xaa8800, alpha * 0.8);
      g.drawCircle(p.x, p.y, p.radius);
      g.endFill();
      g.lineStyle(0);

      // Shine highlight
      g.beginFill(0xffffff, alpha * 0.4);
      g.drawCircle(p.x - p.radius * 0.3, p.y - p.radius * 0.3, p.radius * 0.35);
      g.endFill();
    }
  }
}
