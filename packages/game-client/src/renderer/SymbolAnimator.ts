// SymbolAnimator — idle glow / pulse animations for Wild and Scatter symbols.
// Renders a translucent overlay on top of the reel container.
// Only active when the reels are stopped (grid is cleared during spin).

import * as PIXI from 'pixi.js';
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

export class SymbolAnimator {
  readonly container: PIXI.Container;
  private gfx: PIXI.Graphics;
  private frame = 0;

  /** Current visible grid [reel][row]. Empty array = reels are spinning, skip animation. */
  private grid: number[][] = [];

  constructor() {
    this.container = new PIXI.Container();
    this.gfx = new PIXI.Graphics();
    this.container.addChild(this.gfx);
  }

  /** Called each frame by the render loop with the current visible symbol grid. */
  setGrid(grid: number[][]): void {
    this.grid = grid;
  }

  update(): void {
    this.frame++;
    const g = this.gfx;
    g.clear();

    if (this.grid.length === 0) return;

    for (let reel = 0; reel < REEL_COUNT; reel++) {
      const col = this.grid[reel];
      if (!col) continue;
      for (let row = 0; row < VISIBLE_ROWS; row++) {
        const sym = col[row];
        if      (sym === WILD_ID)    this.drawWildGlow(g, reel, row);
        else if (sym === SCATTER_ID) this.drawScatterEffect(g, reel, row);
      }
    }
  }

  // ---- Per-symbol effects ----

  private drawWildGlow(g: PIXI.Graphics, reel: number, row: number): void {
    const x     = cellX(reel);
    const y     = cellY(row);
    const pulse = (Math.sin(this.frame * 0.09) + 1) / 2; // 0–1 oscillation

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
