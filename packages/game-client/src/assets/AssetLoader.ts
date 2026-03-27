// Asset loader — PixiJS Assets API with progress reporting
// Generates colored placeholder textures when sprite sheets are not available.

import * as PIXI from 'pixi.js';
import { SYMBOLS } from '../config';
import type { SymbolDef } from '../types';

export interface LoadProgress {
  loaded: number;
  total: number;
  percent: number;
}

export type ProgressCallback = (progress: LoadProgress) => void;

/**
 * Returns a texture atlas for symbol sprites.
 * If real sprite sheets exist at /assets/symbols/*.png they are loaded;
 * otherwise a canvas-generated placeholder is returned.
 */
export class AssetLoader {
  private symbolTextures = new Map<number, PIXI.Texture>();
  private bgTexture: PIXI.Texture | null = null;

  async load(onProgress?: ProgressCallback): Promise<void> {
    const total = SYMBOLS.length + 1; // symbols + background
    let loaded = 0;

    const report = () => {
      loaded++;
      onProgress?.({ loaded, total, percent: Math.round((loaded / total) * 100) });
    };

    // Try loading real assets; fall back to generated placeholders
    await Promise.all(
      SYMBOLS.map(async (sym) => {
        const url = `/assets/symbols/${sym.name}.png`;
        let texture: PIXI.Texture;
        try {
          texture = await PIXI.Assets.load<PIXI.Texture>(url);
        } catch {
          texture = generateSymbolTexture(sym);
        }
        this.symbolTextures.set(sym.id, texture);
        report();
      }),
    );

    // Background
    try {
      this.bgTexture = await PIXI.Assets.load<PIXI.Texture>('/assets/bg.jpg');
    } catch {
      this.bgTexture = generateBgTexture();
    }
    report();
  }

  getSymbolTexture(symbolId: number): PIXI.Texture {
    return this.symbolTextures.get(symbolId) ?? PIXI.Texture.WHITE;
  }

  getBackground(): PIXI.Texture {
    return this.bgTexture ?? PIXI.Texture.WHITE;
  }
}

// ---- Placeholder texture generators ----

function generateSymbolTexture(sym: SymbolDef): PIXI.Texture {
  const W = 110;
  const H = 100;
  const canvas = document.createElement('canvas');
  canvas.width  = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Background rounded rect
  const radius = 12;
  ctx.fillStyle = `#${sym.color.toString(16).padStart(6, '0')}`;
  roundRect(ctx, 2, 2, W - 4, H - 4, radius);
  ctx.fill();

  // Border
  ctx.strokeStyle = `#${sym.textColor.toString(16).padStart(6, '0')}`;
  ctx.lineWidth = 2.5;
  roundRect(ctx, 2, 2, W - 4, H - 4, radius);
  ctx.stroke();

  // Emoji / label
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (sym.label.length <= 2) {
    // Single emoji — draw large
    ctx.font = `${H * 0.45}px serif`;
    ctx.fillText(sym.label, W / 2, H / 2 - 4);
  } else {
    // Text label (WILD, BÔNUS)
    ctx.font = `bold ${H * 0.28}px Arial`;
    ctx.fillStyle = `#${sym.textColor.toString(16).padStart(6, '0')}`;
    ctx.fillText(sym.label, W / 2, H / 2);
  }

  // Symbol name below emoji
  if (sym.label.length <= 2) {
    ctx.font = `bold 11px Arial`;
    ctx.fillStyle = `#${sym.textColor.toString(16).padStart(6, '0')}`;
    ctx.fillText(sym.name.toUpperCase(), W / 2, H - 14);
  }

  return PIXI.Texture.from(canvas);
}

function generateBgTexture(): PIXI.Texture {
  const W = 600;
  const H = 720;
  const canvas = document.createElement('canvas');
  canvas.width  = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Deep purple carnival gradient
  const grd = ctx.createRadialGradient(W / 2, H / 3, 0, W / 2, H / 2, W);
  grd.addColorStop(0,   '#2d0057');
  grd.addColorStop(0.6, '#1a0033');
  grd.addColorStop(1,   '#0d001a');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, W, H);

  return PIXI.Texture.from(canvas);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
