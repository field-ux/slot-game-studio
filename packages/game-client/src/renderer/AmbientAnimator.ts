// AmbientAnimator — 4-layer animated background atmosphere
// Layer 1: Nebula/aurora blobs (slow drifting, alpha-pulsing radial gradients)
// Layer 2: Hex grid (static pattern with slow alpha pulse)
// Layer 3: Floating micro-particles (depth-simulated tiny dots)
// Layer 4: Confetti (updated neon palette) + twinkling edge lights

import * as PIXI from 'pixi.js';
import { GAME_WIDTH, GAME_HEIGHT, AMBIENT_CONFETTI_COUNT, AMBIENT_LIGHT_COUNT } from '../config';

// ---- Nebula blob data ----

interface NebulaBlob {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: number;
  phase: number;
  phaseSpeed: number;
}

const NEBULA_COLORS = [0x00ffcc, 0xff00aa, 0x6600ff];
const NEBULA_COUNT = 6;

// ---- Micro-particle data ----

interface MicroParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: number;
  alpha: number;
  speed: number; // depth factor: smaller = slower
}

const MICRO_COLORS = [0x00ffcc, 0xffd700, 0xffffff, 0xff00aa];
const MICRO_COUNT = 50;

// ---- Confetti & lights ----

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  size: number;
  rotation: number;
  vRotation: number;
  alpha: number;
}

interface LightDot {
  x: number;
  y: number;
  phase: number;
  speed: number;
  color: number;
  radius: number;
}

// Updated neon palette for confetti
const CONFETTI_COLORS = [0xffd700, 0xff00aa, 0x00aaff, 0x00ffcc, 0x88ff00];
const LIGHT_COLORS    = [0xffd700, 0xff6b00, 0xff00cc, 0xffffff, 0x00ffcc, 0x00aaff];

// Hex grid constants
const HEX_COLOR  = 0x4400aa;
const HEX_RADIUS = 24;  // circumradius of each hexagon

export class AmbientAnimator {
  readonly container: PIXI.Container;

  // Layer graphics (back to front)
  private nebulaGfx: PIXI.Graphics;
  private hexGfx: PIXI.Graphics;
  private microGfx: PIXI.Graphics;
  private confettiGfx: PIXI.Graphics;

  // Data
  private nebulaBlobs: NebulaBlob[] = [];
  private microParticles: MicroParticle[] = [];
  private confetti: ConfettiPiece[] = [];
  private lights: LightDot[] = [];
  private frame = 0;

  // Pre-rendered hex grid texture to avoid redrawing every frame
  private hexGridTexture: PIXI.Texture | null = null;
  private hexSprite: PIXI.Sprite | null = null;

  constructor() {
    this.container = new PIXI.Container();
    this.container.alpha = 0.55;

    // Layer 1: Nebula blobs
    this.nebulaGfx = new PIXI.Graphics();
    this.container.addChild(this.nebulaGfx);

    // Layer 2: Hex grid
    this.hexGfx = new PIXI.Graphics();
    this.buildHexGrid();
    this.container.addChild(this.hexGfx);

    // Layer 3: Micro-particles
    this.microGfx = new PIXI.Graphics();
    this.container.addChild(this.microGfx);

    // Layer 4: Confetti + lights
    this.confettiGfx = new PIXI.Graphics();
    this.container.addChild(this.confettiGfx);

    // Initialize all layers
    this.initNebula();
    this.initMicroParticles();
    this.spawnConfetti();
    this.initLights();
  }

  // ---- Layer 1: Nebula ----

  private initNebula(): void {
    for (let i = 0; i < NEBULA_COUNT; i++) {
      this.nebulaBlobs.push({
        x: Math.random() * GAME_WIDTH,
        y: Math.random() * GAME_HEIGHT,
        vx: (Math.random() - 0.5) * 0.3,   // 0.1–0.2 px/frame drift
        vy: (Math.random() - 0.5) * 0.3,
        radius: 80 + Math.random() * 80,     // 80–160px
        color: NEBULA_COLORS[i % NEBULA_COLORS.length],
        phase: Math.random() * Math.PI * 2,
        phaseSpeed: 0.008 + Math.random() * 0.006,
      });
    }
  }

  // ---- Layer 2: Hex grid ----

  private buildHexGrid(): void {
    const g = this.hexGfx;
    g.clear();

    const r = HEX_RADIUS;
    const h = r * Math.sqrt(3);
    const colStep = r * 1.5;
    const rowStep = h;

    const cols = Math.ceil(GAME_WIDTH / colStep) + 2;
    const rows = Math.ceil(GAME_HEIGHT / rowStep) + 2;

    g.lineStyle(1, HEX_COLOR, 0.08);

    for (let col = -1; col < cols; col++) {
      for (let row = -1; row < rows; row++) {
        const cx = col * colStep;
        const cy = row * rowStep + (col % 2 === 0 ? 0 : rowStep / 2);
        this.drawHex(g, cx, cy, r);
      }
    }

    g.lineStyle(0);
    g.alpha = 0.08;
  }

  private drawHex(g: PIXI.Graphics, cx: number, cy: number, r: number): void {
    const verts: number[] = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i - Math.PI / 6;
      verts.push(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
    }
    g.drawPolygon(verts);
  }

  // ---- Layer 3: Micro-particles ----

  private initMicroParticles(): void {
    for (let i = 0; i < MICRO_COUNT; i++) {
      const depthFactor = 0.3 + Math.random() * 0.7; // 0.3 = far, 1.0 = near
      this.microParticles.push({
        x: Math.random() * GAME_WIDTH,
        y: Math.random() * GAME_HEIGHT,
        vx: (Math.random() - 0.5) * 0.4 * depthFactor,
        vy: (Math.random() - 0.5) * 0.4 * depthFactor,
        radius: 1 + depthFactor * 2,           // 1–3 px
        color: MICRO_COLORS[Math.floor(Math.random() * MICRO_COLORS.length)],
        alpha: 0.2 + depthFactor * 0.5,         // dimmer = farther
        speed: depthFactor,
      });
    }
  }

  // ---- Layer 4: Confetti + lights ----

  private spawnConfetti(): void {
    for (let i = 0; i < AMBIENT_CONFETTI_COUNT; i++) {
      this.confetti.push(
        this.makeConfettiPiece(Math.random() * GAME_WIDTH, Math.random() * GAME_HEIGHT),
      );
    }
  }

  private makeConfettiPiece(x: number, y: number): ConfettiPiece {
    return {
      x,
      y,
      vx:        (Math.random() - 0.5) * 0.7,
      vy:        0.25 + Math.random() * 0.55,
      color:     CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      size:      2 + Math.random() * 3.5,
      rotation:  Math.random() * Math.PI * 2,
      vRotation: (Math.random() - 0.5) * 0.055,
      alpha:     0.25 + Math.random() * 0.35,
    };
  }

  private initLights(): void {
    const count = AMBIENT_LIGHT_COUNT;
    for (let i = 0; i < count; i++) {
      const topEdge = i % 2 === 0;
      this.lights.push({
        x:      20 + (GAME_WIDTH - 40) * (i / (count - 1)),
        y:      topEdge ? 6 : GAME_HEIGHT - 6,
        phase:  (i / count) * Math.PI * 2,
        speed:  0.03 + Math.random() * 0.04,
        color:  LIGHT_COLORS[i % LIGHT_COLORS.length],
        radius: 3 + Math.random() * 2,
      });
    }
  }

  // ---- Update all layers ----

  update(): void {
    this.frame++;
    this.updateNebula();
    this.updateHexPulse();
    this.updateMicroParticles();
    this.updateConfettiAndLights();
  }

  private updateNebula(): void {
    const g = this.nebulaGfx;
    g.clear();

    for (const blob of this.nebulaBlobs) {
      blob.x += blob.vx;
      blob.y += blob.vy;
      blob.phase += blob.phaseSpeed;

      // Wrap around edges
      if (blob.x < -blob.radius)          blob.x = GAME_WIDTH + blob.radius;
      if (blob.x > GAME_WIDTH + blob.radius) blob.x = -blob.radius;
      if (blob.y < -blob.radius)           blob.y = GAME_HEIGHT + blob.radius;
      if (blob.y > GAME_HEIGHT + blob.radius) blob.y = -blob.radius;

      // Alpha pulse: 0.08–0.18
      const alpha = 0.08 + (Math.sin(blob.phase) + 1) / 2 * 0.10;

      // Draw as a filled circle with very low alpha
      g.beginFill(blob.color, alpha);
      g.drawCircle(blob.x, blob.y, blob.radius);
      g.endFill();

      // Softer outer halo
      g.beginFill(blob.color, alpha * 0.3);
      g.drawCircle(blob.x, blob.y, blob.radius * 1.5);
      g.endFill();
    }
  }

  private updateHexPulse(): void {
    // Animate hex grid alpha: 0.05 + sin(frame * 0.005) * 0.03
    this.hexGfx.alpha = 0.05 + Math.sin(this.frame * 0.005) * 0.03;
  }

  private updateMicroParticles(): void {
    const g = this.microGfx;
    g.clear();

    for (const p of this.microParticles) {
      p.x += p.vx;
      p.y += p.vy;

      // Wrap around edges
      if (p.x < -5)              p.x = GAME_WIDTH + 5;
      if (p.x > GAME_WIDTH + 5)  p.x = -5;
      if (p.y < -5)              p.y = GAME_HEIGHT + 5;
      if (p.y > GAME_HEIGHT + 5) p.y = -5;

      g.beginFill(p.color, p.alpha);
      g.drawCircle(p.x, p.y, p.radius);
      g.endFill();
    }
  }

  private updateConfettiAndLights(): void {
    const g = this.confettiGfx;
    g.clear();

    // Drifting confetti
    for (const p of this.confetti) {
      p.x        += p.vx;
      p.y        += p.vy;
      p.rotation += p.vRotation;

      if (p.y > GAME_HEIGHT + 12) {
        p.x  = Math.random() * GAME_WIDTH;
        p.y  = -12;
        p.vx = (Math.random() - 0.5) * 0.7;
      }
      if (p.x < -12)              p.x = GAME_WIDTH + 12;
      if (p.x > GAME_WIDTH + 12)  p.x = -12;

      const cos = Math.cos(p.rotation);
      const sin = Math.sin(p.rotation);
      const s   = p.size;
      g.beginFill(p.color, p.alpha);
      g.drawPolygon([
        p.x + cos * s,         p.y + sin * s,
        p.x - sin * s * 0.55,  p.y + cos * s * 0.55,
        p.x - cos * s,         p.y - sin * s,
        p.x + sin * s * 0.55,  p.y - cos * s * 0.55,
      ]);
      g.endFill();
    }

    // Twinkling edge lights
    for (const light of this.lights) {
      light.phase += light.speed;
      const brightness = (Math.sin(light.phase) + 1) / 2;
      const alpha  = 0.35 + brightness * 0.65;
      const radius = light.radius * (0.6 + brightness * 0.55);

      // Core dot
      g.beginFill(light.color, alpha);
      g.drawCircle(light.x, light.y, radius);
      g.endFill();

      // Soft glow halo
      g.beginFill(light.color, alpha * 0.22);
      g.drawCircle(light.x, light.y, radius * 2.8);
      g.endFill();
    }
  }
}
