// AmbientAnimator — subtle background carnival atmosphere
// Floating confetti that drifts across the screen and twinkling edge lights.
// Rendered below the reel container so particles appear behind the game panel.

import * as PIXI from 'pixi.js';
import { GAME_WIDTH, GAME_HEIGHT, AMBIENT_CONFETTI_COUNT, AMBIENT_LIGHT_COUNT } from '../config';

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

const CONFETTI_COLORS = [0xffd700, 0xff6b00, 0xff00cc, 0x00ffcc, 0x00aaff, 0xff4444, 0x44ff44];
const LIGHT_COLORS    = [0xffd700, 0xff6b00, 0xff00cc, 0xffffff, 0x00ffcc, 0x00aaff];

export class AmbientAnimator {
  readonly container: PIXI.Container;
  private gfx: PIXI.Graphics;
  private confetti: ConfettiPiece[] = [];
  private lights: LightDot[] = [];

  constructor() {
    this.container = new PIXI.Container();
    this.container.alpha = 0.55;
    this.gfx = new PIXI.Graphics();
    this.container.addChild(this.gfx);
    this.spawnConfetti();
    this.initLights();
  }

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

  update(): void {
    const g = this.gfx;
    g.clear();

    // Drifting confetti
    for (const p of this.confetti) {
      p.x        += p.vx;
      p.y        += p.vy;
      p.rotation += p.vRotation;

      if (p.y > GAME_HEIGHT + 12) {
        // Respawn at top with fresh horizontal drift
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
      // Diamond shape rotated by p.rotation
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
      const brightness = (Math.sin(light.phase) + 1) / 2; // 0–1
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
