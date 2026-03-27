// GameRenderer — root PixiJS Application, responsive layout, render loop
// Owns the stage hierarchy: background → reel container → win effects → UI

import * as PIXI from 'pixi.js';
import { ReelContainer } from './ReelContainer';
import { WinEffects }    from './WinEffects';
import { GameUI }        from './UI';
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

    // Background
    const bgSprite = new PIXI.Sprite(assets.getBackground());
    bgSprite.width  = GAME_WIDTH;
    bgSprite.height = GAME_HEIGHT;
    this.app.stage.addChild(bgSprite);

    // Decorative top/bottom borders
    const topBorder = buildGlowBar(GAME_WIDTH, 4, 0x6600cc);
    topBorder.y = 0;
    this.app.stage.addChild(topBorder);

    // Reel container
    this.reelContainer = new ReelContainer(assets);
    this.reelContainer.container.x = 0;
    this.reelContainer.container.y = REEL_AREA_TOP;
    this.app.stage.addChild(this.reelContainer.container);

    // Win effects (rendered on top of reels)
    this.winEffects = new WinEffects();
    this.winEffects.container.x = 0;
    this.winEffects.container.y = REEL_AREA_TOP;
    this.app.stage.addChild(this.winEffects.container);

    // UI (header + footer)
    this.ui = new GameUI(uiCallbacks);
    this.app.stage.addChild(this.ui.container);

    // Responsive resize
    window.addEventListener('resize', () => this.resize());
    this.resize();

    // Ticker
    this.app.ticker.add(() => {
      this.reelContainer.update();
      this.winEffects.update();
    });
  }

  private resize(): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scaleX = vw / GAME_WIDTH;
    const scaleY = vh / GAME_HEIGHT;
    const scale  = Math.min(scaleX, scaleY);

    const canvas  = this.app.view as HTMLCanvasElement;
    canvas.style.width  = `${GAME_WIDTH * scale}px`;
    canvas.style.height = `${GAME_HEIGHT * scale}px`;
  }

  showWins(result: SpinResult, onDone: () => void): void {
    this.winEffects.onComplete = onDone;
    this.winEffects.show(result, WIN_DISPLAY_FRAMES);
  }

  hideWins(): void {
    this.winEffects.hide();
  }
}

function buildGlowBar(width: number, height: number, color: number): PIXI.Graphics {
  const g = new PIXI.Graphics();
  g.beginFill(color, 0.6);
  g.drawRect(0, 0, width, height);
  g.endFill();
  return g;
}
