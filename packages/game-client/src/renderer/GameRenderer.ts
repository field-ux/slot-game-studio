// GameRenderer — root PixiJS Application, responsive layout, render loop.
// Stage hierarchy (back to front):
//   background → ambientAnimator → borders → reelContainer
//   → symbolAnimator → winEffects → screenFlash → ui

import * as PIXI from 'pixi.js';
import { ReelContainer }    from './ReelContainer';
import { WinEffects }       from './WinEffects';
import { GameUI }           from './UI';
import { AmbientAnimator }  from './AmbientAnimator';
import { SymbolAnimator }   from './SymbolAnimator';
import type { AssetLoader } from '../assets/AssetLoader';
import type { UICallback }  from './UI';
import type { SpinResult }  from '../types';
import {
  GAME_WIDTH, GAME_HEIGHT, REEL_AREA_TOP, WIN_DISPLAY_FRAMES,
} from '../config';

export class GameRenderer {
  private app: PIXI.Application;
  readonly reelContainer: ReelContainer;
  readonly winEffects: WinEffects;
  readonly ui: GameUI;

  private ambientAnimator: AmbientAnimator;
  private symbolAnimator: SymbolAnimator;

  // Full-screen flash overlay (big / mega wins)
  private flashLayer: PIXI.Graphics;
  private flashAlpha = 0;
  private pendingFlashes = 0;
  private flashCooldown = 0;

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

    // 1. Background
    const bgSprite = new PIXI.Sprite(assets.getBackground());
    bgSprite.width  = GAME_WIDTH;
    bgSprite.height = GAME_HEIGHT;
    this.app.stage.addChild(bgSprite);

    // 2. Ambient atmosphere (behind reel panel)
    this.ambientAnimator = new AmbientAnimator();
    this.app.stage.addChild(this.ambientAnimator.container);

    // 3. Decorative top glow bar
    const topBorder = buildGlowBar(GAME_WIDTH, 4, 0x6600cc);
    topBorder.y = 0;
    this.app.stage.addChild(topBorder);

    // 4. Reel container
    this.reelContainer = new ReelContainer(assets);
    this.reelContainer.container.x = 0;
    this.reelContainer.container.y = REEL_AREA_TOP;
    this.app.stage.addChild(this.reelContainer.container);

    // 5. Symbol idle animations (on top of reels, behind win effects)
    this.symbolAnimator = new SymbolAnimator();
    this.symbolAnimator.container.x = 0;
    this.symbolAnimator.container.y = REEL_AREA_TOP;
    this.app.stage.addChild(this.symbolAnimator.container);

    // 6. Win effects
    this.winEffects = new WinEffects();
    this.winEffects.container.x = 0;
    this.winEffects.container.y = REEL_AREA_TOP;
    this.app.stage.addChild(this.winEffects.container);

    // 7. Full-screen flash layer
    this.flashLayer = new PIXI.Graphics();
    this.flashLayer.beginFill(0xffffff);
    this.flashLayer.drawRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    this.flashLayer.endFill();
    this.flashLayer.alpha = 0;
    this.app.stage.addChild(this.flashLayer);

    // 8. UI (header + footer) — always on top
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
      this.symbolAnimator.update();

      this.ui.update();
      this.updateFlash();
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
}

function buildGlowBar(width: number, height: number, color: number): PIXI.Graphics {
  const g = new PIXI.Graphics();
  g.beginFill(color, 0.6);
  g.drawRect(0, 0, width, height);
  g.endFill();
  return g;
}
