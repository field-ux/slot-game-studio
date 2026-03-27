// Individual reel — scrolling symbol strip with spin/stop animation
// Uses PixiJS Container + mask to clip visible rows
// Includes 3D cylinder perspective and motion blur during spin

import * as PIXI from 'pixi.js';
import { MotionBlurFilter } from 'pixi-filters';
import {
  SYMBOL_WIDTH, SYMBOL_HEIGHT, SYMBOL_STRIDE, VISIBLE_ROWS,
  SPIN_SPEED_MAX, SPIN_ACCEL_FRAMES, SPIN_MIN_DURATION,
  BOUNCE_OVERSHOOT, BOUNCE_FRAMES, REEL_INNER_PAD,
  ANTICIPATION_SLOW_FRAMES, ANTICIPATION_HOLD_FRAMES, ANTICIPATION_SPEED,
  visualQuality,
} from '../config';
import type { AssetLoader } from '../assets/AssetLoader';

// Number of extra symbol slots rendered above/below the visible window
const BUFFER_SLOTS = 2;
const TOTAL_SLOTS  = VISIBLE_ROWS + BUFFER_SLOTS * 2;

// Cylinder perspective scales for visible rows (top, middle, bottom)
const CYLINDER_SCALES = [0.82, 1.0, 0.82];
const CYLINDER_BRIGHTNESS = [0.75, 1.0, 0.75];

type ReelPhase = 'idle' | 'accel' | 'spin' | 'anticipate' | 'decel' | 'bounce' | 'done';

export class Reel {
  readonly container: PIXI.Container;
  private mask: PIXI.Graphics;
  private symbolContainer: PIXI.Container;
  private sprites: PIXI.Sprite[] = [];

  /** Which symbol IDs are on this reel's strip */
  private strip: number[];

  /** Current scroll offset in pixels (0 = strip[0] is at top of visible area) */
  private scrollOffset = 0;

  /** Phase of animation */
  private phase: ReelPhase = 'idle';
  private frameCount = 0;
  private velocity = 0;
  private targetOffset = 0;  // pixel offset to land on
  private bounceStart = 0;
  private bounceDir = 0;

  /** Resolved stop position (index into strip) set when spin result arrives */
  private pendingStop: number | null = null;
  private minFrames = SPIN_MIN_DURATION;

  /** When true, reel will enter 'anticipate' phase before decelerating */
  private shouldAnticipate = false;
  private anticipateFrames = 0;

  /** Motion blur filter applied during spin */
  private motionBlur: MotionBlurFilter | null = null;

  /** Reel index (0-4) for alternating skew direction */
  readonly reelIndex: number;

  onStopped: (() => void) | null = null;

  constructor(
    strip: number[],
    private readonly assets: AssetLoader,
    x: number,
    reelIndex = 0,
  ) {
    this.strip = strip;
    this.reelIndex = reelIndex;
    this.container = new PIXI.Container();
    this.container.x = x;

    // Mask: clip to visible rows
    const maskH = VISIBLE_ROWS * SYMBOL_STRIDE + REEL_INNER_PAD;
    this.mask = new PIXI.Graphics();
    this.mask.beginFill(0xffffff);
    this.mask.drawRect(0, 0, SYMBOL_WIDTH, maskH);
    this.mask.endFill();
    this.mask.x = x;
    this.mask.y = 0;

    this.symbolContainer = new PIXI.Container();
    this.symbolContainer.mask = this.mask;

    // Create sprite pool (TOTAL_SLOTS sprites)
    for (let i = 0; i < TOTAL_SLOTS; i++) {
      const sprite = new PIXI.Sprite(PIXI.Texture.WHITE);
      sprite.width  = SYMBOL_WIDTH;
      sprite.height = SYMBOL_HEIGHT;
      this.symbolContainer.addChild(sprite);
      this.sprites.push(sprite);
    }

    this.container.addChild(this.symbolContainer);

    // Motion blur — only in high quality mode
    if (visualQuality === 'high') {
      this.motionBlur = new MotionBlurFilter([0, 0], 5);
      this.motionBlur.enabled = false;
      this.symbolContainer.filters = [this.motionBlur];
    }

    // Apply alternating skew for subtle 3D angle
    const skewDir = reelIndex % 2 === 0 ? 1 : -1;
    this.container.skew.x = 0.018 * skewDir;

    this.updateSprites();
  }

  getMask(): PIXI.Graphics {
    return this.mask;
  }

  get isStopped(): boolean {
    return this.phase === 'idle' || this.phase === 'done';
  }

  /** Returns the symbol IDs currently visible (top to bottom) */
  getVisibleSymbols(): number[] {
    const baseIndex = Math.floor(this.scrollOffset / SYMBOL_STRIDE) % this.strip.length;
    return Array.from({ length: VISIBLE_ROWS }, (_, i) => {
      const idx = (baseIndex + i) % this.strip.length;
      return this.strip[(idx + this.strip.length) % this.strip.length];
    });
  }

  /** Start spinning. minFrames ensures at least N frames before stopping. */
  spin(minFrames = SPIN_MIN_DURATION): void {
    this.phase            = 'accel';
    this.frameCount       = 0;
    this.velocity         = 0;
    this.minFrames        = minFrames;
    this.pendingStop      = null;
    this.shouldAnticipate = false;
    this.anticipateFrames = 0;

    // Enable motion blur during spin
    if (this.motionBlur) {
      this.motionBlur.enabled = true;
    }
  }

  /** Provide the target stop position (strip index). Reel will decelerate to it. */
  stop(stopIndex: number): void {
    this.pendingStop = stopIndex;
  }

  /**
   * Flag this reel to pause dramatically before stopping (near-win anticipation).
   * Must be called while the reel is still in the 'spin' phase to take effect.
   */
  setAnticipate(on: boolean): void {
    this.shouldAnticipate = on;
  }

  update(): void {
    switch (this.phase) {
      case 'idle':
      case 'done':
        return;

      case 'accel':
        this.frameCount++;
        this.velocity = Math.min(SPIN_SPEED_MAX, (this.frameCount / SPIN_ACCEL_FRAMES) * SPIN_SPEED_MAX);
        this.scrollOffset += this.velocity;
        this.wrapOffset();
        if (this.frameCount >= SPIN_ACCEL_FRAMES) this.phase = 'spin';
        break;

      case 'spin':
        this.frameCount++;
        this.scrollOffset += SPIN_SPEED_MAX;
        this.wrapOffset();

        if (this.pendingStop !== null && this.frameCount >= this.minFrames) {
          if (this.shouldAnticipate) {
            this.phase = 'anticipate';
            this.anticipateFrames = 0;
            this.shouldAnticipate = false;
          } else {
            this.beginDecel();
          }
        }
        break;

      case 'anticipate': {
        this.anticipateFrames++;
        const totalAnticipateFrames = ANTICIPATION_SLOW_FRAMES + ANTICIPATION_HOLD_FRAMES;

        if (this.anticipateFrames <= ANTICIPATION_SLOW_FRAMES) {
          // Smoothly decelerate to anticipation speed
          const t = this.anticipateFrames / ANTICIPATION_SLOW_FRAMES;
          this.velocity = SPIN_SPEED_MAX * (1 - t) + ANTICIPATION_SPEED * t;
        } else {
          // Hold at low speed — dramatic pause
          this.velocity = ANTICIPATION_SPEED;
        }
        this.scrollOffset += this.velocity;
        this.wrapOffset();
        this.updateSprites();

        if (this.anticipateFrames >= totalAnticipateFrames && this.pendingStop !== null) {
          this.beginDecel();
        }
        break;
      }

      case 'decel': {
        this.frameCount++;
        // Ease toward targetOffset
        const remaining = this.targetOffset - this.scrollOffset;
        if (Math.abs(remaining) < 1) {
          this.scrollOffset = this.targetOffset;
          this.phase = 'bounce';
          this.frameCount = 0;
          this.bounceStart = this.targetOffset;
          this.bounceDir   = 1;
          // Disable motion blur when approaching stop
          if (this.motionBlur) this.motionBlur.enabled = false;
        } else {
          const eased = remaining * 0.18;
          this.velocity   = Math.max(1, eased);
          this.scrollOffset += this.velocity;
        }
        this.updateSprites();
        break;
      }

      case 'bounce': {
        this.frameCount++;
        const t = this.frameCount / BOUNCE_FRAMES;
        if (t >= 1) {
          this.scrollOffset = this.targetOffset;
          this.phase = 'done';
          this.updateSprites();
          this.onStopped?.();
        } else {
          // Overshoot then snap back
          const overshoot = BOUNCE_OVERSHOOT * Math.sin(t * Math.PI);
          this.scrollOffset = this.targetOffset + overshoot;
          this.updateSprites();
        }
        break;
      }
    }

    // Update motion blur velocity vector (points downward during spin)
    if (this.motionBlur && this.motionBlur.enabled) {
      const blurStrength = Math.min(this.velocity / SPIN_SPEED_MAX, 1) * 18;
      this.motionBlur.velocity.x = 0;
      this.motionBlur.velocity.y = blurStrength;
    }

    if (this.phase === 'accel' || this.phase === 'spin') {
      this.updateSprites();
    }
  }

  private beginDecel(): void {
    const stop = this.pendingStop!;
    // Target pixel offset = stop * SYMBOL_STRIDE, rounded to next strip wrap
    const targetBase = stop * SYMBOL_STRIDE;
    const currentWrapped = this.scrollOffset % (this.strip.length * SYMBOL_STRIDE);
    // Advance to next occurrence of targetBase in the strip (always forward)
    let delta = targetBase - currentWrapped;
    if (delta <= 0) delta += this.strip.length * SYMBOL_STRIDE;
    // Ensure we always advance at least one full spin for smooth decel
    if (delta < SPIN_SPEED_MAX * 10) delta += this.strip.length * SYMBOL_STRIDE;
    this.targetOffset = this.scrollOffset + delta;
    this.phase = 'decel';
    this.frameCount = 0;
  }

  private wrapOffset(): void {
    const stripLen = this.strip.length * SYMBOL_STRIDE;
    if (this.scrollOffset >= stripLen * 100) {
      this.scrollOffset = this.scrollOffset % stripLen;
    }
  }

  private updateSprites(): void {
    const stripLen  = this.strip.length;
    const strideLen = SYMBOL_STRIDE;
    const isAtRest = this.phase === 'idle' || this.phase === 'done';

    // Which strip slot is at the top of the visible window
    const topPixel   = this.scrollOffset - BUFFER_SLOTS * strideLen;
    const baseSlot   = Math.floor(topPixel / strideLen);
    const baseOffset = topPixel - baseSlot * strideLen;

    for (let i = 0; i < TOTAL_SLOTS; i++) {
      const slot      = baseSlot + i;
      const stripIdx  = ((slot % stripLen) + stripLen) % stripLen;
      const symbolId  = this.strip[stripIdx];
      const texture   = this.assets.getSymbolTexture(symbolId);
      const sprite    = this.sprites[i];

      sprite.texture  = texture;
      sprite.y        = i * strideLen - baseOffset;
      sprite.width    = SYMBOL_WIDTH;
      sprite.height   = SYMBOL_HEIGHT;

      // Apply cylinder perspective for visible rows when at rest or bouncing
      const visibleRow = i - BUFFER_SLOTS;
      if (visibleRow >= 0 && visibleRow < VISIBLE_ROWS && (isAtRest || this.phase === 'bounce')) {
        const scaleY = CYLINDER_SCALES[visibleRow] ?? 1.0;
        sprite.scale.y = scaleY * (SYMBOL_HEIGHT / texture.height || 1);
        sprite.alpha = CYLINDER_BRIGHTNESS[visibleRow] ?? 1.0;
      } else {
        sprite.alpha = 1;
      }
    }
  }

  /** Highlight or dim this reel during win presentation. */
  setHighlight(on: boolean): void {
    this.symbolContainer.alpha = on ? 1 : 0.35;
  }

  resetHighlight(): void {
    this.symbolContainer.alpha = 1;
  }
}
