// Win effects — payline overlays, win amount counters, particle celebration.
// Supports four win celebration tiers based on payout-to-bet ratio:
//   small   (<10× bet)  — shockwave + bloom-glow payline + coin burst with glow trails
//   medium  (≥10× bet)  — + micro-shake, neon confetti, win counter tick-up
//   big     (≥50× bet)  — + edge vignette, camera zoom, extended particle shower
//   mega    (≥100× bet) — + chromatic aberration bursts, golden aurora, lightning bolts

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

// ---- Easing helpers ----

function easeOutElastic(t: number): number {
  if (t === 0 || t === 1) return t;
  return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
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
  trailX: number; trailY: number; // previous position for glow trail
}

interface ShockwaveRing {
  cx: number; cy: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: number;
}

interface LightningBolt {
  segments: { x: number; y: number }[];
  life: number;
  maxLife: number;
  alpha: number;
}

type WinTier = 'small' | 'medium' | 'big' | 'mega';

export class WinEffects {
  readonly container: PIXI.Container;

  // Internal wrapper that receives camera zoom transforms
  private innerContainer: PIXI.Container;
  private overlayLayer: PIXI.Graphics;
  private particleLayer: PIXI.Graphics;
  private coinLayer: PIXI.Graphics;
  private effectLayer: PIXI.Graphics; // shockwaves, vignette, aurora, lightning
  private winTextContainer: PIXI.Container;

  private particles: Particle[] = [];
  private coinParticles: CoinParticle[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private lightningBolts: LightningBolt[] = [];
  private activeWins: WinEntry[] = [];
  private flashFrame = 0;
  private flashCycle = 0;
  private currentWinIndex = 0;
  private displayFrames = 0;
  private totalFrames = 0;
  private tier: WinTier = 'small';

  // Screen shake state
  private shakeFramesLeft = 0;

  // Camera zoom state
  private zoomFrame = 0;
  private zoomActive = false;

  // Win counter tick-up
  private winCounterTarget = 0;
  private winCounterCurrent = 0;
  private winCounterActive = false;
  private winCounterStartFrame = 0;
  private winCounterPulseFrame = 0;

  // Golden aurora sweep
  private auroraFrame = 0;
  private auroraActive = false;

  // Chromatic aberration burst state
  private chromaticBursts: { frame: number; fired: boolean }[] = [];

  private readonly stageW: number;
  private readonly stageH: number;

  /** Set of winning positions as "reel,row" — used by SymbolAnimator for dimming */
  winningPositions: Set<string> = new Set();
  /** The current tier — exposed for SymbolAnimator coordination */
  currentTier: WinTier = 'small';

  /** Total payout and bet — exposed for symbol win anim coordination */
  totalPayout = 0;
  betAmount = 1;

  onComplete: (() => void) | null = null;

  constructor() {
    this.stageW = REEL_COUNT * (CELL_W + REEL_GAP) + REEL_INNER_PAD * 2;
    this.stageH = VISIBLE_ROWS * SYMBOL_STRIDE + REEL_INNER_PAD * 2;

    this.container = new PIXI.Container();
    this.container.visible = false;

    this.innerContainer  = new PIXI.Container();
    this.overlayLayer    = new PIXI.Graphics();
    this.particleLayer   = new PIXI.Graphics();
    this.coinLayer       = new PIXI.Graphics();
    this.effectLayer     = new PIXI.Graphics();
    this.winTextContainer = new PIXI.Container();

    this.innerContainer.addChild(this.overlayLayer);
    this.innerContainer.addChild(this.coinLayer);
    this.innerContainer.addChild(this.particleLayer);
    this.innerContainer.addChild(this.effectLayer);
    this.innerContainer.addChild(this.winTextContainer);

    this.container.addChild(this.innerContainer);
  }

  show(result: SpinResult, totalFrames: number, betAmount = 1): void {
    if (result.wins.length === 0) {
      this.onComplete?.();
      return;
    }

    const ratio = betAmount > 0 ? result.totalPayout / betAmount : 0;
    this.tier = ratio >= WIN_TIER_MEGA   ? 'mega'
              : ratio >= WIN_TIER_BIG    ? 'big'
              : ratio >= WIN_TIER_MEDIUM ? 'medium'
              : 'small';
    this.currentTier = this.tier;
    this.totalPayout = result.totalPayout;
    this.betAmount = betAmount;

    this.activeWins      = result.wins.filter((w) => w.paylineId >= 0);
    this.flashFrame      = 0;
    this.flashCycle      = 0;
    this.currentWinIndex = 0;
    this.totalFrames     = totalFrames;
    this.displayFrames   = 0;
    this.particles       = [];
    this.coinParticles   = [];
    this.shockwaves      = [];
    this.lightningBolts  = [];
    this.container.visible = true;
    this.shakeFramesLeft = 0;
    this.zoomFrame       = 0;
    this.zoomActive      = false;
    this.auroraFrame     = 0;
    this.auroraActive    = false;
    this.chromaticBursts = [];
    this.winCounterActive  = false;
    this.winCounterCurrent = 0;
    this.winCounterTarget  = 0;
    this.winCounterPulseFrame = 0;

    // Build set of winning reel/row positions
    this.winningPositions.clear();
    for (const win of result.wins) {
      const payline = PAYLINES.find((p) => p.id === win.paylineId);
      if (!payline) continue;
      for (let reel = 0; reel < win.count; reel++) {
        this.winningPositions.add(`${reel},${payline.rows[reel]}`);
      }
    }

    // Reset inner container transform
    this.innerContainer.position.set(0, 0);
    this.innerContainer.scale.set(1);
    this.innerContainer.pivot.set(0, 0);

    // --- Small Win effects (all tiers) ---
    this.spawnShockwave(this.stageW / 2, this.stageH / 2, 0xffd700);
    this.spawnCoinBurst(30, this.stageW / 2, this.stageH / 2);

    // --- Medium Win additions ---
    if (this.tier === 'medium' || this.tier === 'big' || this.tier === 'mega') {
      this.shakeFramesLeft = 3;
      this.spawnNeonConfetti(100);
      this.winCounterTarget = result.totalPayout;
      this.winCounterCurrent = 0;
      this.winCounterActive = true;
      this.winCounterStartFrame = 0;
    }

    // --- Big Win additions ---
    if (this.tier === 'big' || this.tier === 'mega') {
      this.zoomActive = true;
      this.zoomFrame = 0;
      this.spawnExtendedParticleShower(200);
    }

    // --- Mega Win additions ---
    if (this.tier === 'mega') {
      // 3 chromatic bursts: frames 10, 16, 22
      this.chromaticBursts = [
        { frame: 10, fired: false },
        { frame: 16, fired: false },
        { frame: 22, fired: false },
      ];
      this.auroraActive = true;
      this.auroraFrame = 0;
      this.spawnLightningFromCorners(3);
    }

    // General celebration particles (scale with tier)
    this.spawnCelebrationParticles(result.totalPayout);
  }

  hide(): void {
    this.container.visible = false;
    this.particles       = [];
    this.coinParticles   = [];
    this.shockwaves      = [];
    this.lightningBolts  = [];
    this.activeWins      = [];
    this.winningPositions.clear();
    this.overlayLayer.clear();
    this.particleLayer.clear();
    this.coinLayer.clear();
    this.effectLayer.clear();
    this.winTextContainer.removeChildren();
    this.innerContainer.position.set(0, 0);
    this.innerContainer.scale.set(1);
    this.innerContainer.pivot.set(0, 0);
    this.shakeFramesLeft = 0;
    this.zoomActive = false;
    this.auroraActive = false;
    this.winCounterActive = false;
  }

  update(): void {
    if (!this.container.visible) return;

    this.displayFrames++;
    if (this.displayFrames >= this.totalFrames) {
      this.hide();
      this.onComplete?.();
      return;
    }

    // Screen micro-shake (medium+)
    if (this.shakeFramesLeft > 0) {
      const dx = (Math.random() - 0.5) * 8; // ±4px
      const dy = (Math.random() - 0.5) * 8;
      this.innerContainer.position.set(dx, dy);
      this.shakeFramesLeft--;
      if (this.shakeFramesLeft === 0) {
        this.innerContainer.position.set(0, 0);
      }
    }

    // Camera zoom (big+)
    if (this.zoomActive) {
      this.zoomFrame++;
      const zoomInDuration = 20;
      const zoomOutDuration = 20;
      const totalZoom = zoomInDuration + zoomOutDuration;
      if (this.zoomFrame <= zoomInDuration) {
        const t = easeOutCubic(this.zoomFrame / zoomInDuration);
        const s = 1.0 + 0.05 * t;
        this.innerContainer.pivot.set(this.stageW / 2, this.stageH / 2);
        this.innerContainer.position.set(this.stageW / 2, this.stageH / 2);
        this.innerContainer.scale.set(s);
      } else if (this.zoomFrame <= totalZoom) {
        const t = (this.zoomFrame - zoomInDuration) / zoomOutDuration;
        const s = 1.05 - 0.05 * t;
        this.innerContainer.scale.set(s);
      } else {
        this.innerContainer.scale.set(1);
        this.innerContainer.pivot.set(0, 0);
        this.innerContainer.position.set(0, 0);
        this.zoomActive = false;
      }
    }

    // Chromatic aberration simulation (mega) — RGB offset flash
    if (this.chromaticBursts.length > 0) {
      for (const burst of this.chromaticBursts) {
        if (!burst.fired && this.displayFrames >= burst.frame) {
          burst.fired = true;
          // Simulate chromatic aberration: red/blue offset flickers
          // Drawn in effectLayer update below
        }
      }
    }

    // Cycle through wins
    const frameCycleLen = WIN_FLASH_DURATION * WIN_FLASH_COUNT;
    const frameInCycle  = this.displayFrames % Math.max(1, frameCycleLen);
    if (frameInCycle === 0 && this.displayFrames > 0 && this.activeWins.length > 1) {
      this.currentWinIndex = (this.currentWinIndex + 1) % this.activeWins.length;
    }

    this.overlayLayer.clear();
    this.effectLayer.clear();
    this.winTextContainer.removeChildren();

    if (this.activeWins.length > 0) {
      const flashOn = Math.floor(this.displayFrames / (WIN_FLASH_DURATION / 2)) % 2 === 0;
      const win = this.activeWins[this.currentWinIndex];
      if (win && flashOn) this.drawPayline(win);
    }

    this.updateShockwaves();
    this.updateParticles();
    this.updateCoinParticles();
    this.updateEdgeVignette();
    this.updateAurora();
    this.updateLightning();
    this.updateChromaticFlash();
    this.updateWinCounter();
  }

  // ---- Payline rendering (enhanced with bloom glow) ----

  private drawPayline(win: WinEntry): void {
    const payline = PAYLINES.find((p) => p.id === win.paylineId);
    if (!payline) return;

    const g = this.overlayLayer;
    const points: { x: number; y: number }[] = [];
    for (let reel = 0; reel < win.count; reel++) {
      const row = payline.rows[reel];
      points.push({
        x: cellX(reel) + CELL_W / 2,
        y: cellY(row) + CELL_H / 2,
      });
    }

    // Bloom-enhanced glow (wide soft line underneath)
    g.lineStyle(14, payline.color, 0.15);
    g.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);

    // Mid glow
    g.lineStyle(8, payline.color, 0.3);
    g.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);

    // Core bright line
    g.lineStyle(3, payline.color, 0.95);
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

  // ---- Shockwave ----

  private spawnShockwave(cx: number, cy: number, color: number): void {
    this.shockwaves.push({
      cx, cy,
      radius: 5,
      maxRadius: Math.max(this.stageW, this.stageH) * 0.6,
      life: 0,
      maxLife: 30,
      color,
    });
  }

  private updateShockwaves(): void {
    const g = this.effectLayer;
    this.shockwaves = this.shockwaves.filter((s) => s.life < s.maxLife);
    for (const s of this.shockwaves) {
      s.life++;
      const t = s.life / s.maxLife;
      s.radius = s.maxRadius * easeOutCubic(t);
      const alpha = (1 - t) * 0.6;
      const lineW = 3 * (1 - t) + 1;
      g.lineStyle(lineW, s.color, alpha);
      g.drawCircle(s.cx, s.cy, s.radius);
      g.lineStyle(0);
    }
  }

  // ---- Coin burst with glow trails (Small Win) ----

  private spawnCoinBurst(count: number, cx: number, cy: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 5;
      this.coinParticles.push({
        x: cx, y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3,
        radius: 4 + Math.random() * 4,
        alpha: 0.85 + Math.random() * 0.15,
        life: 0,
        maxLife: 50 + Math.floor(Math.random() * 40),
        trailX: cx,
        trailY: cy,
      });
    }
  }

  // ---- Neon confetti (Medium Win) ----

  private spawnNeonConfetti(count: number): void {
    const neonColors = [0xffd700, 0xff00aa, 0x00aaff, 0x00ffcc];
    for (let i = 0; i < count; i++) {
      const color = neonColors[Math.floor(Math.random() * neonColors.length)];
      this.particles.push({
        x: Math.random() * this.stageW,
        y: -10 - Math.random() * 40,
        vx: (Math.random() - 0.5) * 3,
        vy: 1 + Math.random() * 3,
        life: 0,
        maxLife: 80 + Math.floor(Math.random() * 60),
        color,
        size: 3 + Math.random() * 4,
        rotation: Math.random() * Math.PI * 2,
        vRotation: (Math.random() - 0.5) * 0.4,
      });
    }
  }

  // ---- Extended particle shower (Big Win) — 3 origin points ----

  private spawnExtendedParticleShower(count: number): void {
    const origins = [
      { x: this.stageW * 0.15, y: this.stageH / 2 },  // left-center
      { x: this.stageW * 0.85, y: this.stageH / 2 },  // right-center
      { x: this.stageW / 2,    y: 0 },                  // top-center
    ];
    const colors = [0xffd700, 0xff6b00, 0xff00cc, 0x00ffcc, 0x00aaff, 0xffffff];
    const perOrigin = Math.floor(count / origins.length);
    for (const origin of origins) {
      for (let i = 0; i < perOrigin; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2 + Math.random() * 6;
        this.particles.push({
          x: origin.x + (Math.random() - 0.5) * 30,
          y: origin.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 70 + Math.floor(Math.random() * 50),
          color: colors[Math.floor(Math.random() * colors.length)],
          size: 3 + Math.random() * 5,
          rotation: Math.random() * Math.PI * 2,
          vRotation: (Math.random() - 0.5) * 0.3,
        });
      }
    }
  }

  // ---- Lightning bolts from corners (Mega Win) ----

  private spawnLightningFromCorners(repeatCount: number): void {
    const corners = [
      { x: 0, y: 0 },
      { x: this.stageW, y: 0 },
      { x: 0, y: this.stageH },
      { x: this.stageW, y: this.stageH },
    ];
    const centerX = this.stageW / 2;
    const centerY = this.stageH / 2;

    for (let rep = 0; rep < repeatCount; rep++) {
      for (const corner of corners) {
        const segments: { x: number; y: number }[] = [];
        const steps = 15;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const bx = corner.x + (centerX - corner.x) * t + (Math.random() - 0.5) * 30;
          const by = corner.y + (centerY - corner.y) * t + (Math.random() - 0.5) * 30;
          segments.push({ x: bx, y: by });
        }
        this.lightningBolts.push({
          segments,
          life: 0,
          maxLife: 12 + rep * 20, // stagger repeats
          alpha: 0.9,
        });
      }
    }
  }

  // ---- General celebration particles ----

  private spawnCelebrationParticles(totalPayout: number): void {
    const baseCount = this.tier === 'mega' ? 200
                    : this.tier === 'big'  ? 150
                    : this.tier === 'medium' ? 80
                    : Math.min(80, Math.max(30, Math.floor(totalPayout * 5)));

    const colors = [0xffd700, 0xff6b00, 0xff00cc, 0x00ffcc, 0x00aaff, 0xffffff];

    for (let i = 0; i < baseCount; i++) {
      const color = colors[Math.floor(Math.random() * colors.length)];
      this.particles.push({
        x: Math.random() * this.stageW,
        y: this.stageH / 2 + Math.random() * this.stageH * 0.3,
        vx: (Math.random() - 0.5) * (this.tier === 'mega' ? 6 : 4),
        vy: -(2 + Math.random() * (this.tier === 'big' || this.tier === 'mega' ? 10 : 6)),
        life: 0,
        maxLife: 60 + Math.floor(Math.random() * 60),
        color,
        size: (this.tier === 'mega' ? 5 : 3) + Math.random() * 5,
        rotation: Math.random() * Math.PI * 2,
        vRotation: (Math.random() - 0.5) * 0.3,
      });
    }
  }

  // ---- Particle update / draw ----

  private updateParticles(): void {
    const g = this.particleLayer;
    g.clear();

    this.particles = this.particles.filter((p) => p.life < p.maxLife);

    for (const p of this.particles) {
      p.life++;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.18;
      p.vx *= 0.99;
      p.rotation += p.vRotation;

      const alpha = 1 - p.life / p.maxLife;
      g.beginFill(p.color, alpha * 0.9);

      const cos = Math.cos(p.rotation);
      const sin = Math.sin(p.rotation);
      const s = p.size;
      g.drawPolygon([
        p.x + cos * s,       p.y + sin * s,
        p.x - sin * s * 0.5, p.y + cos * s * 0.5,
        p.x - cos * s,       p.y - sin * s,
        p.x + sin * s * 0.5, p.y - cos * s * 0.5,
      ]);
      g.endFill();
    }
  }

  private updateCoinParticles(): void {
    const g = this.coinLayer;
    g.clear();

    this.coinParticles = this.coinParticles.filter((p) => p.life < p.maxLife);

    for (const p of this.coinParticles) {
      // Store previous position for trail
      p.trailX = p.x;
      p.trailY = p.y;

      p.life++;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.14;

      const lifeRatio = p.life / p.maxLife;
      const alpha = p.alpha * (lifeRatio < 0.8 ? 1 : 1 - (lifeRatio - 0.8) / 0.2);

      // Glow trail — 4px dot at 40% alpha at previous position
      g.beginFill(0xffd700, alpha * 0.4);
      g.drawCircle(p.trailX, p.trailY, 4);
      g.endFill();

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

  // ---- Edge vignette flash (Big+) ----

  private updateEdgeVignette(): void {
    if (this.tier !== 'big' && this.tier !== 'mega') return;

    const g = this.effectLayer;
    const fadeInEnd = 8;
    const holdEnd = fadeInEnd + 20;
    const fadeOutEnd = holdEnd + 12;

    let alpha = 0;
    if (this.displayFrames <= fadeInEnd) {
      alpha = (this.displayFrames / fadeInEnd) * 0.35;
    } else if (this.displayFrames <= holdEnd) {
      alpha = 0.35;
    } else if (this.displayFrames <= fadeOutEnd) {
      alpha = 0.35 * (1 - (this.displayFrames - holdEnd) / 12);
    }

    if (alpha <= 0) return;

    const vigW = 60;
    // Top
    g.beginFill(0xffd700, alpha * 0.5);
    g.drawRect(0, 0, this.stageW, vigW);
    g.endFill();
    // Bottom
    g.beginFill(0xffd700, alpha * 0.5);
    g.drawRect(0, this.stageH - vigW, this.stageW, vigW);
    g.endFill();
    // Left
    g.beginFill(0xffd700, alpha * 0.3);
    g.drawRect(0, 0, vigW, this.stageH);
    g.endFill();
    // Right
    g.beginFill(0xffd700, alpha * 0.3);
    g.drawRect(this.stageW - vigW, 0, vigW, this.stageH);
    g.endFill();
  }

  // ---- Golden aurora sweep (Mega) ----

  private updateAurora(): void {
    if (!this.auroraActive) return;

    this.auroraFrame++;
    const totalDuration = 90; // 3 seconds at 30fps (matched to spec)
    if (this.auroraFrame > totalDuration) {
      this.auroraActive = false;
      return;
    }

    const g = this.effectLayer;
    const t = this.auroraFrame / totalDuration;
    // Aurora rectangle sweeps from bottom to top
    const auroraH = 120;
    const yPos = this.stageH * (1 - t) - auroraH / 2;
    // Alpha peaks at midpoint: 0 → 0.25 → 0
    const alpha = t < 0.5 ? t * 2 * 0.25 : (1 - t) * 2 * 0.25;

    g.beginFill(0xffd700, alpha);
    g.drawRect(0, yPos, this.stageW, auroraH);
    g.endFill();
  }

  // ---- Lightning bolt rendering ----

  private updateLightning(): void {
    const g = this.effectLayer;
    this.lightningBolts = this.lightningBolts.filter((b) => b.life < b.maxLife + 8);

    for (const bolt of this.lightningBolts) {
      bolt.life++;
      // Each bolt is visible for ~8 frames after its start offset
      const localLife = bolt.life - (bolt.maxLife - 12);
      if (localLife < 0 || localLife > 8) continue;

      const alpha = localLife < 4 ? 0.9 : 0.9 * (1 - (localLife - 4) / 4);
      if (alpha <= 0 || bolt.segments.length < 2) continue;

      // Bright core
      g.lineStyle(2, 0xffffff, alpha);
      g.moveTo(bolt.segments[0].x, bolt.segments[0].y);
      for (let i = 1; i < bolt.segments.length; i++) {
        g.lineTo(bolt.segments[i].x, bolt.segments[i].y);
      }

      // Outer glow
      g.lineStyle(5, 0x8888ff, alpha * 0.4);
      g.moveTo(bolt.segments[0].x, bolt.segments[0].y);
      for (let i = 1; i < bolt.segments.length; i++) {
        g.lineTo(bolt.segments[i].x, bolt.segments[i].y);
      }
      g.lineStyle(0);
    }
  }

  // ---- Chromatic aberration flash simulation (Mega) ----

  private updateChromaticFlash(): void {
    if (this.tier !== 'mega') return;

    const g = this.effectLayer;
    for (const burst of this.chromaticBursts) {
      if (!burst.fired) continue;
      const localFrame = this.displayFrames - burst.frame;
      if (localFrame < 0 || localFrame >= 2) continue;

      // Red offset rectangle (shifted left)
      g.beginFill(0xff0000, 0.12);
      g.drawRect(-4, 0, this.stageW, this.stageH);
      g.endFill();
      // Blue offset rectangle (shifted right)
      g.beginFill(0x0000ff, 0.12);
      g.drawRect(4, 0, this.stageW, this.stageH);
      g.endFill();
    }
  }

  // ---- Win counter tick-up (Medium+) ----

  private updateWinCounter(): void {
    if (!this.winCounterActive) return;

    this.winCounterStartFrame++;
    const tickDuration = 60; // 1 second at 60fps
    const t = Math.min(1, this.winCounterStartFrame / tickDuration);
    this.winCounterCurrent = this.winCounterTarget * t;

    if (t >= 1) {
      this.winCounterCurrent = this.winCounterTarget;
      this.winCounterActive = false;
    }

    // Pulse scale on digit change
    const prevDigit = Math.floor((this.winCounterTarget * Math.max(0, t - 0.02)) * 100);
    const curDigit = Math.floor(this.winCounterCurrent * 100);
    if (curDigit !== prevDigit) {
      this.winCounterPulseFrame = 4;
    }

    // Draw the win counter text
    let scale = 1.0;
    if (this.winCounterPulseFrame > 0) {
      const pt = this.winCounterPulseFrame / 4;
      scale = 1.0 + 0.1 * Math.sin(pt * Math.PI);
      this.winCounterPulseFrame--;
    }

    const counterText = new PIXI.Text(`R$ ${this.winCounterCurrent.toFixed(2)}`, {
      fontFamily: 'Arial',
      fontWeight: 'bold',
      fontSize: 32,
      fill: 0xffd700,
      stroke: 0x000000,
      strokeThickness: 5,
      dropShadow: true,
      dropShadowDistance: 2,
      dropShadowColor: 0xff6600,
    });
    counterText.scale.set(scale);
    counterText.x = this.stageW / 2 - counterText.width * scale / 2;
    counterText.y = this.stageH - 40;
    this.winTextContainer.addChild(counterText);
  }
}
