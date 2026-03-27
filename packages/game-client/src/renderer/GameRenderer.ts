// GameRenderer — root PixiJS Application, responsive layout, render loop.
// Stage hierarchy (back to front):
//   gameWorldContainer (bloom applied):
//     background → ambientAnimator → borders → reelContainer
//     → symbolAnimator → winEffects → screenFlash
//   ui (no bloom — stays crisp)

import * as PIXI from 'pixi.js';
import {
  AdvancedBloomFilter,
  ShockwaveFilter,
  RGBSplitFilter,
} from 'pixi-filters';
import { ReelContainer }    from './ReelContainer';
import { WinEffects }       from './WinEffects';
import { GameUI }           from './UI';
import { AmbientAnimator }  from './AmbientAnimator';
import { SymbolAnimator }   from './SymbolAnimator';
import type { AssetLoader } from '../assets/AssetLoader';
import type { UICallback }  from './UI';
import type { SpinResult }  from '../types';
import {
  GAME_WIDTH, GAME_HEIGHT, REEL_AREA_TOP, REEL_AREA_HEIGHT,
  WIN_DISPLAY_FRAMES, visualQuality,
} from '../config';

export class GameRenderer {
  private app: PIXI.Application;
  readonly reelContainer: ReelContainer;
  readonly winEffects: WinEffects;
  readonly ui: GameUI;

  private ambientAnimator: AmbientAnimator;
  private symbolAnimator: SymbolAnimator;

  // Container that wraps everything except UI — bloom is applied here
  private gameWorldContainer: PIXI.Container;

  // Full-screen flash overlay (big / mega wins)
  private flashLayer: PIXI.Graphics;
  private flashAlpha = 0;
  private pendingFlashes = 0;
  private flashCooldown = 0;

  // Post-processing filters
  private bloomFilter: AdvancedBloomFilter | null = null;
  private shockwaveFilter: ShockwaveFilter;
  private rgbSplitFilter: RGBSplitFilter;
  private shockwaveFrame = -1;
  private rgbSplitFrame = -1;

  constructor(
    canvas: HTMLCanvasElement,
    assets: AssetLoader,
    uiCallbacks: UICallback,
  ) {
    this.app = new PIXI.Application({
      view: canvas,
      width:           GAME_WIDTH,
      height:          GAME_HEIGHT,
      backgroundColor: 0x1a0033,
      resolution:      window.devicePixelRatio || 1,
      autoDensity:     true,
      antialias:       true,
    });

    // ---- Game-world container (everything except UI) ----
    this.gameWorldContainer = new PIXI.Container();
    this.app.stage.addChild(this.gameWorldContainer);

    // 1. Background
    const bgSprite = new PIXI.Sprite(assets.getBackground());
    bgSprite.width  = GAME_WIDTH;
    bgSprite.height = GAME_HEIGHT;
    this.gameWorldContainer.addChild(bgSprite);

    // 2. Ambient atmosphere (behind reel panel)
    this.ambientAnimator = new AmbientAnimator();
    this.gameWorldContainer.addChild(this.ambientAnimator.container);

    // 3. Decorative top glow bar
    const topBorder = buildGlowBar(GAME_WIDTH, 4, 0x6600cc);
    topBorder.y = 0;
    this.gameWorldContainer.addChild(topBorder);

    // 4. Reel container
    this.reelContainer = new ReelContainer(assets);
    this.reelContainer.container.x = 0;
    this.reelContainer.container.y = REEL_AREA_TOP;
    this.gameWorldContainer.addChild(this.reelContainer.container);

    // 5. Symbol idle animations (on top of reels, behind win effects)
    this.symbolAnimator = new SymbolAnimator();
    this.symbolAnimator.container.x = 0;
    this.symbolAnimator.container.y = REEL_AREA_TOP;
    this.gameWorldContainer.addChild(this.symbolAnimator.container);

    // 6. Win effects
    this.winEffects = new WinEffects();
    this.winEffects.container.x = 0;
    this.winEffects.container.y = REEL_AREA_TOP;
    this.gameWorldContainer.addChild(this.winEffects.container);

    // 7. Full-screen flash layer
    this.flashLayer = new PIXI.Graphics();
    this.flashLayer.beginFill(0xffffff);
    this.flashLayer.drawRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    this.flashLayer.endFill();
    this.flashLayer.alpha = 0;
    this.gameWorldContainer.addChild(this.flashLayer);

    // ---- Post-processing filters on game world ----
    this.shockwaveFilter = new ShockwaveFilter(
      [GAME_WIDTH / 2, REEL_AREA_TOP + REEL_AREA_HEIGHT / 2],
      { amplitude: 12, wavelength: 80, speed: 200, radius: -1 },
      0,
    );
    this.shockwaveFilter.enabled = false;

    this.rgbSplitFilter = new RGBSplitFilter([0, 0], [0, 0], [0, 0]);
    this.rgbSplitFilter.enabled = false;

    const worldFilters: PIXI.Filter[] = [this.shockwaveFilter, this.rgbSplitFilter];

    if (visualQuality === 'high') {
      this.bloomFilter = new AdvancedBloomFilter({
        threshold:  0.4,
        bloomScale: 0.8,
        brightness: 1.0,
        blur:       8,
      });
      worldFilters.unshift(this.bloomFilter);
    }

    this.gameWorldContainer.filters = worldFilters;

    // 8. UI (header + footer) — always on top, NO bloom
    this.ui = new GameUI(uiCallbacks);
    this.app.stage.addChild(this.ui.container);

    // Responsive resize
    window.addEventListener('resize', () => this.resize());
    this.resize();

    // Render loop
    this.app.ticker.add(() => {
      this.reelContainer.update();
      this.winEffects.update();
      this.ambientAnimator.update();

      // Symbol glows only when reels are at rest
      if (!this.reelContainer.isSpinning) {
        this.symbolAnimator.setGrid(this.reelContainer.getVisibleGrid());
      } else {
        this.symbolAnimator.setGrid([]);
      }

      // Sync win presentation state: dimming + win-pose animations
      const winActive = this.winEffects.container.visible && this.winEffects.winningPositions.size > 0;
      this.symbolAnimator.setWinPresentation(winActive, this.winEffects.winningPositions);

      this.symbolAnimator.update();

      this.ui.update();
      this.updateFlash();
      this.updateShockwave();
      this.updateRGBSplit();
    });
  }

  private resize(): void {
    const scaleX = window.innerWidth  / GAME_WIDTH;
    const scaleY = window.innerHeight / GAME_HEIGHT;
    const scale  = Math.min(scaleX, scaleY);
    const canvas = this.app.view as HTMLCanvasElement;
    canvas.style.width  = `${GAME_WIDTH  * scale}px`;
    canvas.style.height = `${GAME_HEIGHT * scale}px`;
  }

  // ---- Public API ----

  showWins(result: SpinResult, betAmount: number, onDone: () => void): void {
    this.winEffects.onComplete = onDone;
    this.winEffects.show(result, WIN_DISPLAY_FRAMES, betAmount);

    // Trigger shockwave on any win
    this.triggerShockwave();

    // Trigger RGB split on big/mega wins
    const ratio = betAmount > 0 ? result.totalPayout / betAmount : 0;
    if (ratio >= 100) {
      // Mega win: 3 chromatic aberration bursts (2 frames each, 4 frames apart)
      this.triggerRGBSplit();
      setTimeout(() => this.triggerRGBSplit(), (4 + 2) * (1000 / 60));
      setTimeout(() => this.triggerRGBSplit(), (4 + 2) * 2 * (1000 / 60));
    } else if (ratio >= 50) {
      this.triggerRGBSplit();
    }
  }

  hideWins(): void {
    this.winEffects.hide();
  }

  /**
   * Trigger a full-screen colour flash.
   * @param color     Fill colour (default white).
   * @param intensity Peak alpha (0–1).
   * @param count     Number of successive flashes.
   */
  triggerScreenFlash(color = 0xffffff, intensity = 0.75, count = 1): void {
    this.flashLayer.clear();
    this.flashLayer.beginFill(color);
    this.flashLayer.drawRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    this.flashLayer.endFill();
    this.flashAlpha     = intensity;
    this.flashLayer.alpha = intensity;
    this.pendingFlashes = Math.max(0, count - 1);
    this.flashCooldown  = 0;
  }

  /** Radial shockwave at reel center on any win. */
  triggerShockwave(): void {
    this.shockwaveFilter.enabled = true;
    this.shockwaveFilter.time = 0;
    this.shockwaveFrame = 0;
  }

  /** Brief chromatic aberration burst for big/mega wins. */
  triggerRGBSplit(): void {
    this.rgbSplitFilter.enabled = true;
    this.rgbSplitFrame = 0;
  }

  // ---- Private ----

  private updateFlash(): void {
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - 0.045);
      this.flashLayer.alpha = this.flashAlpha;

      if (this.flashAlpha === 0 && this.pendingFlashes > 0) {
        this.pendingFlashes--;
        this.flashCooldown = 8; // frames between flashes
      }
    } else if (this.flashCooldown > 0) {
      this.flashCooldown--;
      if (this.flashCooldown === 0 && this.pendingFlashes >= 0) {
        this.flashAlpha = 0.65;
        this.flashLayer.alpha = this.flashAlpha;
      }
    }
  }

  private updateShockwave(): void {
    if (this.shockwaveFrame < 0) return;
    this.shockwaveFrame++;
    this.shockwaveFilter.time = this.shockwaveFrame / 30; // 0→1 over 30 frames
    if (this.shockwaveFrame >= 30) {
      this.shockwaveFilter.enabled = false;
      this.shockwaveFrame = -1;
    }
  }

  private updateRGBSplit(): void {
    if (this.rgbSplitFrame < 0) return;
    this.rgbSplitFrame++;
    // 2–3 frame burst then fade
    const t = this.rgbSplitFrame;
    if (t <= 3) {
      const intensity = (1 - t / 4) * 12;
      this.rgbSplitFilter.red   = [-intensity, 0] as [number, number];
      this.rgbSplitFilter.green = [0, intensity] as [number, number];
      this.rgbSplitFilter.blue  = [intensity, 0] as [number, number];
    } else {
      this.rgbSplitFilter.red   = [0, 0] as [number, number];
      this.rgbSplitFilter.green = [0, 0] as [number, number];
      this.rgbSplitFilter.blue  = [0, 0] as [number, number];
      this.rgbSplitFilter.enabled = false;
      this.rgbSplitFrame = -1;
    }
  }
}

function buildGlowBar(width: number, height: number, color: number): PIXI.Graphics {
  const g = new PIXI.Graphics();
  g.beginFill(color, 0.6);
  g.drawRect(0, 0, width, height);
  g.endFill();
  return g;
}

