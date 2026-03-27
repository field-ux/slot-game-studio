// SymbolAnimator — idle glow / pulse animations for Wild and Scatter symbols,
// plus win-state animations (bounce, glow burst, 3D flip tease, shimmer)
// and non-winning symbol dimming during win presentations.

import * as PIXI from 'pixi.js';
import { GlowFilter } from 'pixi-filters';
import {
  REEL_COUNT, VISIBLE_ROWS,
  SYMBOL_WIDTH, SYMBOL_HEIGHT, SYMBOL_STRIDE,
  REEL_GAP, REEL_INNER_PAD,
  WILD_ID, SCATTER_ID,
} from '../config';

function cellX(reel: number): number {
  return REEL_INNER_PAD + reel * (SYMBOL_WIDTH + REEL_GAP);
}
function cellY(row: number): number {
  return REEL_INNER_PAD + row * SYMBOL_STRIDE;
}

/** Draw a 4-pointed star centred at (cx, cy). */
function drawStar4(
  g: PIXI.Graphics,
  cx: number,
  cy: number,
  outer: number,
  inner: number,
): void {
  const verts: number[] = [];
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    verts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.drawPolygon(verts);
}

/** Elastic ease-out for bouncy scale animations. */
function easeOutElastic(t: number): number {
  if (t === 0 || t === 1) return t;
  return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
}

// ---- Win animation state per-symbol ----

interface WinAnimState {
  reel: number;
  row: number;
  frame: number;
  active: boolean;
}

export class SymbolAnimator {
  readonly container: PIXI.Container;
  private gfx: PIXI.Graphics;
  private dimLayer: PIXI.Graphics;  // dark overlay for non-winning symbols
  private winGfx: PIXI.Graphics;     // win-state animation graphics
  private frame = 0;

  /** Current visible grid [reel][row]. Empty array = reels are spinning, skip animation. */
  private grid: number[][] = [];

  /** Set of "reel,row" keys that are currently winning — provided by WinEffects. */
  private _winPositions: Set<string> = new Set();

  /** Whether a win presentation is active (triggers dimming + win anims). */
  private _winPresentation = false;

  /** Per-symbol win animation states. */
  private winAnims: WinAnimState[] = [];

  /** GlowFilter for enhanced idle glow quality on special symbols */
  private glowFilter: GlowFilter;

  constructor() {
    this.container = new PIXI.Container();
    this.dimLayer = new PIXI.Graphics();
    this.gfx = new PIXI.Graphics();
    this.winGfx = new PIXI.Graphics();
    this.container.addChild(this.dimLayer);
    this.container.addChild(this.gfx);
    this.container.addChild(this.winGfx);

    // Apply GlowFilter to the gfx layer for soft halo effect on wild/scatter
    this.glowFilter = new GlowFilter({
      distance: 10,
      outerStrength: 2.0,
      innerStrength: 0.5,
      color: 0xff4444,
      quality: 0.3,
    });
    this.gfx.filters = [this.glowFilter];
  }

  /** Called each frame by the render loop with the current visible symbol grid. */
  setGrid(grid: number[][]): void {
    this.grid = grid;
  }

  /** Called by GameRenderer to sync winning positions from WinEffects. */
  setWinPresentation(active: boolean, positions: Set<string>): void {
    const wasActive = this._winPresentation;
    this._winPresentation = active;
    this._winPositions = positions;

    // Start win animations when presentation begins
    if (active && !wasActive) {
      this.winAnims = [];
      for (const key of positions) {
        const [r, row] = key.split(',').map(Number);
        this.winAnims.push({ reel: r, row, frame: 0, active: true });
      }
    }
    if (!active) {
      this.winAnims = [];
    }
  }

  /** Trigger win animation for a specific symbol position. */
  playWinAnimation(reel: number, row: number): void {
    // Check if already animating
    const existing = this.winAnims.find((a) => a.reel === reel && a.row === row);
    if (existing) {
      existing.frame = 0;
      existing.active = true;
    } else {
      this.winAnims.push({ reel, row, frame: 0, active: true });
    }
  }

  update(): void {
    this.frame++;
    const g = this.gfx;
    const dg = this.dimLayer;
    const wg = this.winGfx;
    g.clear();
    dg.clear();
    wg.clear();

    if (this.grid.length === 0) return;

    // Dim non-winning symbols during win presentation
    if (this._winPresentation && this._winPositions.size > 0) {
      for (let reel = 0; reel < REEL_COUNT; reel++) {
        for (let row = 0; row < VISIBLE_ROWS; row++) {
          const key = `${reel},${row}`;
          if (!this._winPositions.has(key)) {
            // Dark overlay at 30% alpha
            dg.beginFill(0x000000, 0.30);
            dg.drawRect(cellX(reel), cellY(row), SYMBOL_WIDTH, SYMBOL_HEIGHT);
            dg.endFill();
          }
        }
      }
    }

    // Idle animations for special symbols
    let hasWild = false;
    for (let reel = 0; reel < REEL_COUNT; reel++) {
      const col = this.grid[reel];
      if (!col) continue;
      for (let row = 0; row < VISIBLE_ROWS; row++) {
        const sym = col[row];
        if (sym === WILD_ID) { this.drawWildGlow(g, reel, row); hasWild = true; }
        else if (sym === SCATTER_ID) this.drawScatterEffect(g, reel, row);
      }
    }

    // Shift GlowFilter color to match dominant special symbol
    this.glowFilter.color = hasWild ? 0xff4444 : 0x8800ff;

    // Win-state animations
    for (const anim of this.winAnims) {
      if (!anim.active) continue;
      anim.frame++;
      this.drawWinAnimation(wg, anim);
    }
  }

  // ---- Win-state animation per symbol ----

  private drawWinAnimation(g: PIXI.Graphics, anim: WinAnimState): void {
    const x = cellX(anim.reel);
    const y = cellY(anim.row);
    const cx = x + SYMBOL_WIDTH / 2;
    const cy = y + SYMBOL_HEIGHT / 2;
    const f = anim.frame;

    // 1. Scale bounce: 1.0 → 1.15 → 1.0 over 12 frames, elastic ease-out
    //    (Drawn as an expanding/contracting border to simulate scale on the overlay)
    if (f <= 12) {
      const t = easeOutElastic(f / 12);
      const scale = 1.0 + 0.15 * (f <= 6 ? f / 6 : 1 - (f - 6) / 6);
      const expand = (scale - 1) * SYMBOL_WIDTH / 2;
      g.lineStyle(3, 0xffd700, 0.7 * Math.max(0, 1 - f / 12));
      g.drawRoundedRect(
        x - expand, y - expand,
        SYMBOL_WIDTH + expand * 2, SYMBOL_HEIGHT + expand * 2, 12,
      );
      g.lineStyle(0);
    }

    // 2. Glow burst: spike brightness 0 → 15 → 5 over 8 frames then hold at 5
    //    Simulated as a bright fill overlay with pulsing alpha
    const glowAlpha = f <= 4
      ? (f / 4) * 0.35          // 0 → 0.35
      : f <= 8
        ? 0.35 - (f - 4) / 4 * 0.2  // 0.35 → 0.15
        : 0.12;                        // hold at subtle glow
    g.beginFill(0xffd700, glowAlpha);
    g.drawRoundedRect(x - 2, y - 2, SYMBOL_WIDTH + 4, SYMBOL_HEIGHT + 4, 10);
    g.endFill();

    // 3. 3D flip tease: skew simulation — draw tapered highlight lines at edges
    if (f <= 6) {
      const skewT = f <= 3 ? f / 3 : 1 - (f - 3) / 3; // 0→1→0
      const skewAmount = skewT * 8; // pixels of "perspective" shift
      const flipAlpha = skewT * 0.25;
      // Left edge bright, right edge dark (simulates directional skew)
      g.beginFill(0xffffff, flipAlpha);
      g.drawRect(x, y, skewAmount, SYMBOL_HEIGHT);
      g.endFill();
      g.beginFill(0x000000, flipAlpha);
      g.drawRect(x + SYMBOL_WIDTH - skewAmount, y, skewAmount, SYMBOL_HEIGHT);
      g.endFill();
    }

    // 4. Shimmer overlay: thin bright line sweeping top to bottom over 10 frames
    if (f >= 4 && f <= 14) {
      const shimmerT = (f - 4) / 10;
      const lineY = y + shimmerT * SYMBOL_HEIGHT;
      const shimmerAlpha = 0.6 * (1 - shimmerT); // fades as it descends
      g.beginFill(0xffffff, shimmerAlpha);
      g.drawRect(x + 4, lineY, SYMBOL_WIDTH - 8, 2);
      g.endFill();
    }

    // Loop the win animation (restart after 30 frames for continuous presentation)
    if (f >= 30) {
      anim.frame = 0;
    }
  }

  // ---- Per-symbol idle effects ----

  private drawWildGlow(g: PIXI.Graphics, reel: number, row: number): void {
    const x     = cellX(reel);
    const y     = cellY(row);
    const pulse = (Math.sin(this.frame * 0.09) + 1) / 2;

    // Outer glow border — pulsing red
    g.lineStyle(4 + pulse * 3, 0xff4444, 0.35 + pulse * 0.45);
    g.beginFill(0xff2222, 0.04 + pulse * 0.07);
    g.drawRoundedRect(x - 4, y - 4, SYMBOL_WIDTH + 8, SYMBOL_HEIGHT + 8, 15);
    g.endFill();
    g.lineStyle(0);

    // Corner spark stars
    const corners = [
      { sx: x,               sy: y },
      { sx: x + SYMBOL_WIDTH, sy: y },
      { sx: x,               sy: y + SYMBOL_HEIGHT },
      { sx: x + SYMBOL_WIDTH, sy: y + SYMBOL_HEIGHT },
    ];
    for (const { sx, sy } of corners) {
      const sparkAlpha = 0.3 + pulse * 0.7;
      const sparkSize  = 4 + pulse * 4;
      g.beginFill(0xffd700, sparkAlpha);
      drawStar4(g, sx, sy, sparkSize, sparkSize * 0.38);
      g.endFill();
    }
  }

  private drawScatterEffect(g: PIXI.Graphics, reel: number, row: number): void {
    const cx    = cellX(reel) + SYMBOL_WIDTH / 2;
    const cy    = cellY(row)  + SYMBOL_HEIGHT / 2;
    const pulse = (Math.sin(this.frame * 0.07 + reel * 0.8) + 1) / 2;

    // Purple glow border
    g.lineStyle(3 + pulse * 2, 0x8800ff, 0.4 + pulse * 0.4);
    g.beginFill(0x4400cc, 0.04 + pulse * 0.06);
    g.drawRoundedRect(cellX(reel) - 3, cellY(row) - 3, SYMBOL_WIDTH + 6, SYMBOL_HEIGHT + 6, 13);
    g.endFill();
    g.lineStyle(0);

    // Four gold star sparkles orbiting the symbol
    const baseAngle = this.frame * 0.035;
    for (let i = 0; i < 4; i++) {
      const angle  = baseAngle + (i / 4) * Math.PI * 2;
      const radius = 34 + pulse * 8;
      const sx     = cx + Math.cos(angle) * radius;
      const sy     = cy + Math.sin(angle) * radius;
      const alpha  = 0.5 + pulse * 0.5;
      const size   = 3.5 + pulse * 2;

      g.beginFill(0xffd700, alpha);
      drawStar4(g, sx, sy, size, size * 0.42);
      g.endFill();
    }
  }
}
