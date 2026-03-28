// Game UI — futuristic holographic HUD panels, energy-orb spin button,
// angular nav buttons, upgraded win banner.
// Overlays: PaytableScreen, InfoScreen, SettingsPanel
// All pure PixiJS — no DOM elements

import * as PIXI from 'pixi.js';
import {
  GAME_WIDTH, GAME_HEIGHT, BET_OPTIONS,
  REEL_AREA_TOP, REEL_AREA_HEIGHT,
  BONUS_TRANSITION_FRAMES, FS_COUNTER_BOUNCE_FRAMES,
} from '../config';
import { PaytableScreen }         from './PaytableScreen';
import { InfoScreen }             from './InfoScreen';
import { SettingsPanel }          from './SettingsPanel';
import type { SpinHistoryEntry }  from './SettingsPanel';

// ---- Layout constants ----
const FOOTER_Y    = REEL_AREA_TOP + REEL_AREA_HEIGHT + 16;  // 460
const FOOTER_H    = GAME_HEIGHT - FOOTER_Y - 8;              // 252
const BET_ROW_Y   = FOOTER_Y + 10;                          // 470
const SPIN_CTR_Y  = FOOTER_Y + 110;                         // 570
const NAV_BAR_Y   = FOOTER_Y + 200;                         // 660

const HEADER_H    = REEL_AREA_TOP - 6;                      // 114
const PANEL_SKEW  = 14;                                      // px of parallelogram slant
const SCAN_PERIOD = 180;                                     // frames for scan-line sweep

// ---- Text styles ----
const TEXT_STYLE_LABEL: Partial<PIXI.ITextStyle> = {
  fontFamily: 'Arial', fontSize: 11, fill: 0xaaaaaa, fontWeight: 'bold',
};
const TEXT_STYLE_VALUE: Partial<PIXI.ITextStyle> = {
  fontFamily: 'Arial', fontSize: 20, fill: 0xffd700, fontWeight: 'bold',
  letterSpacing: 3,
  dropShadow: true, dropShadowDistance: 1, dropShadowColor: 0x000000,
};
const TEXT_STYLE_WIN: Partial<PIXI.ITextStyle> = {
  fontFamily: 'Arial', fontSize: 28, fill: 0xffd700, fontWeight: 'bold',
  stroke: 0x000000, strokeThickness: 4,
  dropShadow: true, dropShadowDistance: 3, dropShadowColor: 0xffd700,
  dropShadowBlur: 12,
};

// Ease helpers
function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export type UICallback = {
  onSpin:           () => void;
  onBetUp:          () => void;
  onBetDown:        () => void;
  onMaxBet:         () => void;
  onToggleMute:     () => void;
  onToggleAutoplay: () => void;
  onToggleTurbo:    () => void;
};

// Re-export for GameController
export type { SpinHistoryEntry };

// ---- Draw helpers (module-level) ----

/** Draw a static circuit-trace pattern inside given bounds */
function drawCircuitPattern(g: PIXI.Graphics, ox: number, oy: number, w: number, h: number): void {
  g.lineStyle(1, 0x220044, 0.12);
  // Horizontal traces
  const hTraces = [
    [0.05, 0.35, 0.20], [0.15, 0.55, 0.40], [0.45, 0.85, 0.60],
    [0.10, 0.40, 0.80], [0.60, 0.95, 0.30], [0.20, 0.50, 0.70],
  ];
  for (const [x1f, x2f, yf] of hTraces) {
    const y = oy + h * yf;
    const x1 = ox + w * x1f;
    const x2 = ox + w * x2f;
    g.moveTo(x1, y);
    g.lineTo(x2, y);
    g.drawRect(x2 - 2, y - 2, 4, 4);
  }
  // Vertical connections
  const vTraces = [
    [0.35, 0.20, 0.40], [0.55, 0.40, 0.60],
    [0.40, 0.60, 0.80], [0.85, 0.30, 0.60],
  ];
  for (const [xf, y1f, y2f] of vTraces) {
    const x = ox + w * xf;
    g.moveTo(x, oy + h * y1f);
    g.lineTo(x, oy + h * y2f);
  }
}

/** Draw a parallelogram polygon */
function drawParallelogram(
  g: PIXI.Graphics, x: number, y: number, w: number, h: number, skew: number,
  fill: number, fillAlpha: number, stroke: number, strokeAlpha: number,
): void {
  g.beginFill(fill, fillAlpha);
  g.lineStyle(1, stroke, strokeAlpha);
  g.drawPolygon([
    x + skew, y,
    x + w, y,
    x + w - skew, y + h,
    x, y + h,
  ]);
  g.endFill();
}

export class GameUI {
  readonly container: PIXI.Container;

  // Header values
  private balanceValue!: PIXI.Text;
  private betDisplayTxt!: PIXI.Text;
  private winValue!:     PIXI.Text;

  // Spin button
  private spinButton!:   PIXI.Container;
  private spinBg!:       PIXI.Graphics;
  private spinText!:     PIXI.Text;
  private spinOuterRing!: PIXI.Graphics;
  private spinRotatingArc!: PIXI.Graphics;
  private spinFlash!:    PIXI.Graphics;
  private spinPressPhase: 'idle' | 'down' | 'up' = 'idle';
  private spinPressFrame = 0;
  private spinInnerFlashFrames = 0;

  // Autoplay button
  private autoBtnBg!:    PIXI.Graphics;
  private autoBtnTxt!:   PIXI.Text;

  // Turbo button
  private turboBtnBg!:   PIXI.Graphics;
  private turboBtnTxt!:  PIXI.Text;

  // Mute nav icon
  private muteNavTxt!:   PIXI.Text;
  private muteNavBg!:    PIXI.Graphics;

  // Nav button glow layers (for mute active state)
  private navGlowLayers: Map<string, PIXI.Graphics> = new Map();

  // Scan-line graphics
  private headerScanLine!: PIXI.Graphics;
  private footerScanLine!: PIXI.Graphics;

  // Free spins overlay
  private freeSpinsOverlay!:   PIXI.Container;
  private freeSpinsCountText!: PIXI.Text;
  private freeSpinsPanel!:     PIXI.Graphics;
  private freeSpinsParticleGfx!: PIXI.Graphics;
  private freeSpinsScanLine!:  PIXI.Graphics;

  // Free spins entry animation state
  private fsParticles: { x: number; y: number; vx: number; vy: number; life: number; maxLife: number; color: number; size: number }[] = [];
  private fsScanLineFrame = 0;
  private fsScanLineActive = false;
  private fsGlowPulseActive = false;

  // Win banner animation
  private winBannerAmtText: PIXI.Text | null = null;
  private winBannerSparkleGfx: PIXI.Graphics | null = null;
  private winBannerEntryFrame = 0;
  private winBannerAnimating = false;

  // Overlay screens
  readonly paytableScreen: PaytableScreen;
  readonly infoScreen:     InfoScreen;
  readonly settingsPanel:  SettingsPanel;

  // Animation state
  private _spinEnabled    = true;
  private _muted          = false;
  private _turbo          = false;
  private frame           = 0;
  private overlayAnimFrame  = 0;
  private overlayAnimating  = false;
  private counterBounceFrame = 0;

  constructor(private readonly callbacks: UICallback) {
    this.container = new PIXI.Container();

    // Instantiate overlay screens
    this.paytableScreen = new PaytableScreen();
    this.infoScreen     = new InfoScreen();
    this.settingsPanel  = new SettingsPanel();

    this.buildHeader();
    this.buildFooter();
    this.buildFreeSpinsOverlay();

    // Overlay screens on top of everything
    this.container.addChild(this.paytableScreen.container);
    this.container.addChild(this.infoScreen.container);
    this.container.addChild(this.settingsPanel.container);

    // Wire settings panel callbacks through UICallback
    this.settingsPanel.onMuteToggle  = () => this.callbacks.onToggleMute();
    this.settingsPanel.onTurboToggle = () => this.callbacks.onToggleTurbo();
  }

  // ================================================================
  //  Build: Header (parallelogram panel + circuit + scan-line)
  // ================================================================

  private buildHeader(): void {
    // Parallelogram background
    const headerBg = new PIXI.Graphics();
    drawParallelogram(headerBg, 0, 0, GAME_WIDTH, HEADER_H,
      PANEL_SKEW, 0x050015, 0.92, 0x3300aa, 0.8);
    this.container.addChild(headerBg);

    // Circuit pattern overlay (static)
    const circuit = new PIXI.Graphics();
    drawCircuitPattern(circuit, 0, 0, GAME_WIDTH, HEADER_H);
    this.container.addChild(circuit);

    // Scan-line (animated in update())
    this.headerScanLine = new PIXI.Graphics();
    this.headerScanLine.beginFill(0x4400cc, 0.5);
    this.headerScanLine.drawRect(0, 0, GAME_WIDTH, 2);
    this.headerScanLine.endFill();
    this.headerScanLine.y = 0;
    this.container.addChild(this.headerScanLine);

    // Title
    const title = new PIXI.Text('🎭 CARNAVAL SLOTS', {
      fontFamily: 'Arial', fontSize: 22, fill: 0xffd700, fontWeight: 'bold',
      stroke: 0x440088, strokeThickness: 3,
    });
    title.x = GAME_WIDTH / 2 - title.width / 2;
    title.y = 8;
    this.container.addChild(title);

    // Balance panel (left) — dark LED-style box
    const balBg = new PIXI.Graphics();
    balBg.beginFill(0x220044, 0.8);
    balBg.lineStyle(1, 0x6600cc, 0.7);
    balBg.drawRoundedRect(14, 44, 130, 52, 6);
    balBg.endFill();
    this.container.addChild(balBg);

    const balLabel = new PIXI.Text('SALDO', TEXT_STYLE_LABEL);
    balLabel.x = 24;
    balLabel.y = 50;
    this.container.addChild(balLabel);

    this.balanceValue = new PIXI.Text('R$ 0.00', TEXT_STYLE_VALUE);
    this.balanceValue.x = 24;
    this.balanceValue.y = 64;
    this.container.addChild(this.balanceValue);

    // Win panel (right) — dark LED-style box
    const winBg = new PIXI.Graphics();
    winBg.beginFill(0x220044, 0.8);
    winBg.lineStyle(1, 0x6600cc, 0.7);
    winBg.drawRoundedRect(GAME_WIDTH - 144, 44, 130, 52, 6);
    winBg.endFill();
    this.container.addChild(winBg);

    const winLabel = new PIXI.Text('GANHOS', TEXT_STYLE_LABEL);
    winLabel.x = GAME_WIDTH - 134;
    winLabel.y = 50;
    this.container.addChild(winLabel);

    this.winValue = new PIXI.Text('R$ 0.00', TEXT_STYLE_VALUE);
    this.winValue.x = GAME_WIDTH - 134;
    this.winValue.y = 64;
    this.container.addChild(this.winValue);
  }

  // ================================================================
  //  Build: Footer (parallelogram panel + bright top line + circuit)
  // ================================================================

  private buildFooter(): void {
    // Parallelogram background
    const footerBg = new PIXI.Graphics();
    drawParallelogram(footerBg, 0, FOOTER_Y, GAME_WIDTH, FOOTER_H,
      PANEL_SKEW, 0x050015, 0.92, 0x3300aa, 0.8);
    this.container.addChild(footerBg);

    // Bright top-edge line
    const topLine = new PIXI.Graphics();
    topLine.lineStyle(1, 0x6600ff, 1);
    topLine.moveTo(0, FOOTER_Y);
    topLine.lineTo(GAME_WIDTH, FOOTER_Y);
    this.container.addChild(topLine);

    // Circuit pattern overlay (static)
    const circuit = new PIXI.Graphics();
    drawCircuitPattern(circuit, 0, FOOTER_Y, GAME_WIDTH, FOOTER_H);
    this.container.addChild(circuit);

    // Scan-line (animated, phase offset 90)
    this.footerScanLine = new PIXI.Graphics();
    this.footerScanLine.beginFill(0x4400cc, 0.5);
    this.footerScanLine.drawRect(0, 0, GAME_WIDTH, 2);
    this.footerScanLine.endFill();
    this.footerScanLine.y = FOOTER_Y;
    this.container.addChild(this.footerScanLine);

    this.buildBetControls();
    this.buildSpinArea();
    this.buildNavBar();
  }

  // ================================================================
  //  Build: Bet controls (LED-style value boxes)
  // ================================================================

  private buildBetControls(): void {
    const BTN_W   = 46;
    const BTN_H   = 48;
    const DISP_W  = 118;
    const MAX_W   = 90;
    const GAP     = 8;
    const totalW  = BTN_W + GAP + DISP_W + GAP + BTN_W + GAP + MAX_W;
    const startX  = (GAME_WIDTH - totalW) / 2;

    const dispX   = startX + BTN_W + GAP;
    const plusX   = dispX + DISP_W + GAP;
    const maxX    = plusX + BTN_W + GAP;

    // [−]
    const minusBtn = makeIconButton('−', 0x440088, () => this.callbacks.onBetDown());
    minusBtn.x = startX;
    minusBtn.y = BET_ROW_Y;
    this.container.addChild(minusBtn);

    // Bet display box — dark LED-style
    const dispBg = new PIXI.Graphics();
    dispBg.beginFill(0x220044, 0.9);
    dispBg.lineStyle(1, 0x6600cc, 0.7);
    dispBg.drawRoundedRect(dispX, BET_ROW_Y, DISP_W, BTN_H, 6);
    dispBg.endFill();
    this.container.addChild(dispBg);

    const betLbl = new PIXI.Text('APOSTA', TEXT_STYLE_LABEL);
    betLbl.x = dispX + DISP_W / 2 - betLbl.width / 2;
    betLbl.y = BET_ROW_Y + 4;
    this.container.addChild(betLbl);

    this.betDisplayTxt = new PIXI.Text(`R$ ${BET_OPTIONS[3].toFixed(2)}`, {
      ...TEXT_STYLE_VALUE, fontSize: 17,
    } as Partial<PIXI.ITextStyle>);
    this.betDisplayTxt.x = dispX + DISP_W / 2 - this.betDisplayTxt.width / 2;
    this.betDisplayTxt.y = BET_ROW_Y + 22;
    this.container.addChild(this.betDisplayTxt);

    // [+]
    const plusBtn = makeIconButton('+', 0x440088, () => this.callbacks.onBetUp());
    plusBtn.x = plusX;
    plusBtn.y = BET_ROW_Y;
    this.container.addChild(plusBtn);

    // [MAX APOSTA]
    const maxBtn = new PIXI.Container();
    const maxBg  = new PIXI.Graphics();
    maxBg.beginFill(0x880000, 0.9);
    maxBg.lineStyle(1, 0xff4444, 0.7);
    maxBg.drawRoundedRect(0, 0, MAX_W, BTN_H, 8);
    maxBg.endFill();
    maxBtn.addChild(maxBg);

    const maxL1 = new PIXI.Text('MAX', { fontFamily: 'Arial', fontSize: 13, fill: 0xffd700, fontWeight: 'bold' });
    maxL1.x = MAX_W / 2 - maxL1.width / 2;
    maxL1.y = 8;
    maxBtn.addChild(maxL1);

    const maxL2 = new PIXI.Text('APOSTA', { fontFamily: 'Arial', fontSize: 10, fill: 0xff9999 });
    maxL2.x = MAX_W / 2 - maxL2.width / 2;
    maxL2.y = 28;
    maxBtn.addChild(maxL2);

    maxBtn.x = maxX;
    maxBtn.y = BET_ROW_Y;
    maxBtn.interactive = true;
    maxBtn.cursor = 'pointer';
    maxBtn.on('pointerdown', () => this.callbacks.onMaxBet());
    maxBtn.on('pointerover', () => { maxBg.alpha = 1.0; });
    maxBtn.on('pointerout',  () => { maxBg.alpha = 0.9; });
    this.container.addChild(maxBtn);
  }

  // ================================================================
  //  Build: Spin area (energy-orb spin button + auto/turbo flanks)
  // ================================================================

  private buildSpinArea(): void {
    // AUTO button (left flank)
    const autoContainer = new PIXI.Container();
    this.autoBtnBg  = new PIXI.Graphics();
    this.autoBtnTxt = new PIXI.Text('AUTO', {
      fontFamily: 'Arial', fontSize: 13, fill: 0x888888, fontWeight: 'bold',
    });
    this.drawAutoButton(false, 0);
    autoContainer.addChild(this.autoBtnBg);
    autoContainer.addChild(this.autoBtnTxt);
    autoContainer.x = 18;
    autoContainer.y = SPIN_CTR_Y - 32;
    autoContainer.interactive = true;
    autoContainer.cursor = 'pointer';
    autoContainer.on('pointerdown', () => this.callbacks.onToggleAutoplay());
    this.container.addChild(autoContainer);

    // SPIN button (center) — energy orb
    this.spinButton = new PIXI.Container();
    this.spinBg     = new PIXI.Graphics();

    // Outer oscillating ring (behind main bg)
    this.spinOuterRing = new PIXI.Graphics();
    this.spinButton.addChild(this.spinOuterRing);

    this.drawSpinButton(false);
    this.spinButton.addChild(this.spinBg);

    // Inner flash overlay (for press animation)
    this.spinFlash = new PIXI.Graphics();
    this.spinFlash.beginFill(0xffffff, 0.85);
    this.spinFlash.drawCircle(50, 50, 24);
    this.spinFlash.endFill();
    this.spinFlash.visible = false;
    this.spinButton.addChild(this.spinFlash);

    // Spin label — bold uppercase, letterSpacing: 2
    this.spinText = new PIXI.Text('GIRAR', {
      fontFamily: 'Arial', fontSize: 22, fill: 0xffffff, fontWeight: 'bold',
      stroke: 0x000000, strokeThickness: 3, letterSpacing: 2,
    });
    this.spinText.x = 50 - this.spinText.width / 2;
    this.spinText.y = 50 - this.spinText.height / 2;
    this.spinButton.addChild(this.spinText);

    // Rotating arc overlay (only visible during spin)
    this.spinRotatingArc = new PIXI.Graphics();
    this.spinRotatingArc.visible = false;
    this.spinButton.addChild(this.spinRotatingArc);

    this.spinButton.x = GAME_WIDTH / 2 - 50;
    this.spinButton.y = SPIN_CTR_Y - 50;
    this.spinButton.interactive = true;
    this.spinButton.cursor = 'pointer';
    this.spinButton.on('pointerdown', () => {
      if (this._spinEnabled) {
        // Trigger press animation
        this.spinPressPhase = 'down';
        this.spinPressFrame = 0;
        this.spinInnerFlashFrames = 2;
        this.callbacks.onSpin();
      }
    });
    this.container.addChild(this.spinButton);

    // TURBO button (right flank)
    const turboContainer = new PIXI.Container();
    this.turboBtnBg  = new PIXI.Graphics();
    this.turboBtnTxt = new PIXI.Text('⚡', { fontFamily: 'Arial', fontSize: 24, fill: 0x666644 });
    this.drawTurboButton(false);
    turboContainer.addChild(this.turboBtnBg);
    turboContainer.addChild(this.turboBtnTxt);
    turboContainer.x = GAME_WIDTH - 82;
    turboContainer.y = SPIN_CTR_Y - 32;
    turboContainer.interactive = true;
    turboContainer.cursor = 'pointer';
    turboContainer.on('pointerdown', () => this.callbacks.onToggleTurbo());
    this.container.addChild(turboContainer);
  }

  // ================================================================
  //  Build: Nav bar (angular icon buttons with glow)
  // ================================================================

  private buildNavBar(): void {
    const BTN_W   = 52;
    const BTN_H   = 36;
    const spacing = (GAME_WIDTH - 4 * BTN_W) / 5;

    const navDefs = [
      { icon: '📊', label: 'TABELA', action: () => this.paytableScreen.show() },
      { icon: 'ℹ️',  label: 'INFO',   action: () => this.infoScreen.show() },
      { icon: '🔊', label: 'SOM',    action: () => this.callbacks.onToggleMute() },
      { icon: '⚙️', label: 'CONFIG', action: () => this.settingsPanel.show() },
    ];

    navDefs.forEach((def, i) => {
      const x = spacing + i * (BTN_W + spacing);

      const cont = new PIXI.Container();

      // Glow layer (behind button, for active state — hidden by default)
      const glow = new PIXI.Graphics();
      glow.beginFill(0x9900ff, 0.12);
      glow.drawRoundedRect(-4, -4, BTN_W + 8, BTN_H + 8, 8);
      glow.endFill();
      glow.beginFill(0x9900ff, 0.06);
      glow.drawRoundedRect(-8, -8, BTN_W + 16, BTN_H + 16, 12);
      glow.endFill();
      glow.visible = false;
      cont.addChild(glow);
      this.navGlowLayers.set(def.label, glow);

      // Button background
      const bg = new PIXI.Graphics();
      bg.beginFill(0x0a0020, 0.88);
      bg.lineStyle(1, 0x4400aa, 0.7);
      bg.drawRoundedRect(0, 0, BTN_W, BTN_H, 4);
      bg.endFill();
      cont.addChild(bg);

      const iconTxt = new PIXI.Text(def.icon, { fontFamily: 'Arial', fontSize: 16, fill: 0xffffff });
      iconTxt.x = BTN_W / 2 - iconTxt.width / 2;
      iconTxt.y = 3;
      cont.addChild(iconTxt);

      const lbl = new PIXI.Text(def.label, { fontFamily: 'Arial', fontSize: 9, fill: 0x777777, fontWeight: 'bold' });
      lbl.x = BTN_W / 2 - lbl.width / 2;
      lbl.y = BTN_H - 12;
      cont.addChild(lbl);

      if (def.label === 'SOM') {
        this.muteNavTxt = iconTxt;
        this.muteNavBg  = bg;
      }

      cont.x = x;
      cont.y = NAV_BAR_Y;
      cont.interactive = true;
      cont.cursor = 'pointer';
      cont.on('pointerdown', def.action);
      cont.on('pointerover', () => {
        // Brighten border to 0xcc00ff on hover
        bg.clear();
        bg.beginFill(0x0a0020, 1.0);
        bg.lineStyle(1, 0xcc00ff, 1);
        bg.drawRoundedRect(0, 0, BTN_W, BTN_H, 4);
        bg.endFill();
      });
      cont.on('pointerout', () => {
        bg.clear();
        bg.beginFill(0x0a0020, 0.88);
        bg.lineStyle(1, 0x4400aa, 0.7);
        bg.drawRoundedRect(0, 0, BTN_W, BTN_H, 4);
        bg.endFill();
      });
      this.container.addChild(cont);
    });
  }

  // ================================================================
  //  Drawing helpers
  // ================================================================

  /** Energy-orb spin button: 3 concentric circles + inner ring */
  private drawSpinButton(spinning: boolean): void {
    const g = this.spinBg;
    g.clear();

    // Outer circle (r=50)
    g.beginFill(spinning ? 0x880022 : 0xff0055);
    g.drawCircle(50, 50, 50);
    g.endFill();

    // Mid circle (r=38)
    g.beginFill(spinning ? 0x660022 : 0xcc0044);
    g.drawCircle(50, 50, 38);
    g.endFill();

    // Inner circle (r=24)
    g.beginFill(spinning ? 0x440011 : 0x660033);
    g.drawCircle(50, 50, 24);
    g.endFill();

    // Inner ring — 2 px stroke at r-6 = 44
    g.lineStyle(2, 0xff4477, 0.9);
    g.drawCircle(50, 50, 44);
  }

  private drawAutoButton(active: boolean, count: number): void {
    this.autoBtnBg.clear();
    const bgCol  = active ? 0x003322 : 0x220044;
    const border = active ? 0x00ff66 : 0x6600cc;
    this.autoBtnBg.beginFill(bgCol, 0.9);
    this.autoBtnBg.lineStyle(1, border, 0.85);
    this.autoBtnBg.drawRoundedRect(0, 0, 64, 64, 12);
    this.autoBtnBg.endFill();

    this.autoBtnTxt.text = active && count > 0 ? `${count}` : 'AUTO';
    this.autoBtnTxt.style.fill = active ? 0x44ff88 : 0x888888;
    (this.autoBtnTxt.style as PIXI.TextStyle).fontSize = active && count > 0 ? 20 : 13;
    this.autoBtnTxt.x = 32 - this.autoBtnTxt.width / 2;
    this.autoBtnTxt.y = 32 - this.autoBtnTxt.height / 2;
  }

  private drawTurboButton(turbo: boolean): void {
    this.turboBtnBg.clear();
    const bgCol  = turbo ? 0x443300 : 0x220044;
    const border = turbo ? 0xffdd00 : 0x6600cc;
    this.turboBtnBg.beginFill(bgCol, 0.9);
    this.turboBtnBg.lineStyle(1, border, 0.85);
    this.turboBtnBg.drawRoundedRect(0, 0, 64, 64, 12);
    this.turboBtnBg.endFill();

    this.turboBtnTxt.style.fill = turbo ? 0xffdd00 : 0x555533;
    this.turboBtnTxt.x = 32 - this.turboBtnTxt.width / 2;
    this.turboBtnTxt.y = 32 - this.turboBtnTxt.height / 2;
  }

  // ================================================================
  //  Free Spins Overlay (preserved from existing implementation)
  // ================================================================

  private buildFreeSpinsOverlay(): void {
    this.freeSpinsOverlay = new PIXI.Container();
    this.freeSpinsOverlay.visible = false;
    this.freeSpinsOverlay.pivot.set(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    this.freeSpinsOverlay.position.set(GAME_WIDTH / 2, GAME_HEIGHT / 2);

    const bd = new PIXI.Graphics();
    bd.beginFill(0x000000, 0.85);
    bd.drawRect(-GAME_WIDTH / 2, -GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT);
    bd.endFill();
    this.freeSpinsOverlay.addChild(bd);

    // Particle layer (behind panel)
    this.freeSpinsParticleGfx = new PIXI.Graphics();
    this.freeSpinsOverlay.addChild(this.freeSpinsParticleGfx);

    // Panel (stored as field for glow pulse)
    const panelW = GAME_WIDTH - 60;
    const panelH = 220;
    this.freeSpinsPanel = new PIXI.Graphics();
    this.freeSpinsPanel.beginFill(0x001a00, 0.95);
    this.freeSpinsPanel.lineStyle(3, 0x00ff66, 1);
    this.freeSpinsPanel.drawRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 20);
    this.freeSpinsPanel.endFill();
    this.freeSpinsOverlay.addChild(this.freeSpinsPanel);

    const titleTxt = new PIXI.Text('🎉 RODADAS GRÁTIS! 🎉', {
      fontFamily: 'Arial', fontSize: 32, fill: 0xffd700, fontWeight: 'bold',
      stroke: 0x000000, strokeThickness: 4, align: 'center',
    });
    titleTxt.x = -titleTxt.width / 2;
    titleTxt.y = -90;
    this.freeSpinsOverlay.addChild(titleTxt);

    this.freeSpinsCountText = new PIXI.Text('10 rodadas × 3×', {
      fontFamily: 'Arial', fontSize: 26, fill: 0xffffff, fontWeight: 'bold', align: 'center',
    });
    this.freeSpinsCountText.x = -this.freeSpinsCountText.width / 2;
    this.freeSpinsCountText.y = -28;
    this.freeSpinsOverlay.addChild(this.freeSpinsCountText);

    const subTxt = new PIXI.Text('Ganhos multiplicados por 3×', {
      fontFamily: 'Arial', fontSize: 14, fill: 0x44ffaa, align: 'center',
    });
    subTxt.x = -subTxt.width / 2;
    subTxt.y = 14;
    this.freeSpinsOverlay.addChild(subTxt);

    const tapTxt = new PIXI.Text('Toque para continuar', {
      fontFamily: 'Arial', fontSize: 16, fill: 0x888888, align: 'center',
    });
    tapTxt.x = -tapTxt.width / 2;
    tapTxt.y = 62;
    this.freeSpinsOverlay.addChild(tapTxt);

    // Scan-line overlay (on top of text)
    this.freeSpinsScanLine = new PIXI.Graphics();
    this.freeSpinsOverlay.addChild(this.freeSpinsScanLine);

    this.freeSpinsOverlay.interactive = true;
    this.freeSpinsOverlay.on('pointerdown', () => this.hideFreeSpinsOverlay());
    this.container.addChild(this.freeSpinsOverlay);
  }

  // ================================================================
  //  Render loop
  // ================================================================

  update(): void {
    this.frame++;

    // ---- Scan-line sweep: header (phase 0), footer (phase 90) ----
    const hScanFrame = this.frame % SCAN_PERIOD;
    this.headerScanLine.y = (hScanFrame / SCAN_PERIOD) * HEADER_H;

    const fScanFrame = (this.frame + 90) % SCAN_PERIOD;
    this.footerScanLine.y = FOOTER_Y + (fScanFrame / SCAN_PERIOD) * FOOTER_H;

    // ---- Spin button: press animation ----
    if (this.spinPressPhase !== 'idle') {
      this.spinPressFrame++;
      if (this.spinPressPhase === 'down') {
        const t = Math.min(1, this.spinPressFrame / 3);
        this.spinButton.scale.set(1 - 0.08 * t);
        if (t >= 1) {
          this.spinPressPhase = 'up';
          this.spinPressFrame = 0;
        }
      } else {
        const t = Math.min(1, this.spinPressFrame / 5);
        this.spinButton.scale.set(0.92 + 0.08 * t);
        if (t >= 1) {
          this.spinPressPhase = 'idle';
          this.spinPressFrame = 0;
        }
      }
    } else if (!this._spinEnabled) {
      // Spin pulse while spinning
      const pulse = (Math.sin(this.frame * 0.14) + 1) / 2;
      this.spinButton.scale.set(0.93 + pulse * 0.07);
    } else if (this.spinButton.scale.x !== 1) {
      this.spinButton.scale.set(1);
    }

    // ---- Spin button: inner flash ----
    if (this.spinInnerFlashFrames > 0) {
      this.spinFlash.visible = true;
      this.spinInnerFlashFrames--;
    } else {
      this.spinFlash.visible = false;
    }

    // ---- Spin button: outer oscillating ring (idle) ----
    {
      const a = 0.4 + Math.sin(this.frame * 0.08) * 0.4;
      this.spinOuterRing.clear();
      this.spinOuterRing.lineStyle(2, 0xff0055, a);
      this.spinOuterRing.drawCircle(50, 50, 54);
    }

    // ---- Spin button: rotating arc (only while spinning) ----
    if (!this._spinEnabled) {
      this.spinRotatingArc.visible = true;
      const angle = this.frame * 8 * Math.PI / 180; // 8 degrees/frame
      this.spinRotatingArc.clear();
      this.spinRotatingArc.lineStyle(3, 0xffffff, 0.8);
      this.spinRotatingArc.arc(50, 50, 46, angle, angle + Math.PI * 2 / 3);
    } else {
      this.spinRotatingArc.visible = false;
    }

    // ---- Free spins overlay scale-in ----
    if (this.overlayAnimating) {
      this.overlayAnimFrame++;
      const progress = Math.min(1, this.overlayAnimFrame / BONUS_TRANSITION_FRAMES);
      const eased    = easeOutBack(progress);
      this.freeSpinsOverlay.scale.set(0.25 + eased * 0.75);
      this.freeSpinsOverlay.alpha = Math.min(1, progress * 2);
      if (progress >= 1) this.overlayAnimating = false;
    }

    // Free spins entry particles
    if (this.freeSpinsOverlay.visible && this.fsParticles.length > 0) {
      const pg = this.freeSpinsParticleGfx;
      pg.clear();
      this.fsParticles = this.fsParticles.filter((p) => p.life < p.maxLife);
      for (const p of this.fsParticles) {
        p.life++;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.08;
        const alpha = (1 - p.life / p.maxLife) * 0.85;
        pg.beginFill(p.color, alpha);
        pg.drawCircle(p.x, p.y, p.size * (1 - p.life / p.maxLife * 0.5));
        pg.endFill();
      }
    }

    // Free spins scan-line sweep across overlay text
    if (this.freeSpinsOverlay.visible && this.fsScanLineActive) {
      const sg = this.freeSpinsScanLine;
      sg.clear();
      this.fsScanLineFrame++;
      const sweepDuration = 25;
      if (this.fsScanLineFrame <= sweepDuration) {
        const t = this.fsScanLineFrame / sweepDuration;
        const panelW = GAME_WIDTH - 60;
        const lineX = -panelW / 2 + t * panelW;
        const alpha = 0.7 * (1 - Math.abs(t - 0.5) * 2);
        sg.beginFill(0xffffff, alpha);
        sg.drawRect(lineX, -100, 3, 200);
        sg.endFill();
        sg.beginFill(0x00ff66, alpha * 0.3);
        sg.drawRect(lineX - 8, -100, 19, 200);
        sg.endFill();
      } else {
        this.fsScanLineActive = false;
      }
    }

    // Free spins panel background glow pulse
    if (this.freeSpinsOverlay.visible && this.fsGlowPulseActive) {
      const glowPulse = (Math.sin(this.frame * 0.06) + 1) / 2;
      const panelW = GAME_WIDTH - 60;
      const panelH = 220;
      this.freeSpinsPanel.clear();
      this.freeSpinsPanel.beginFill(0x001a00, 0.95);
      this.freeSpinsPanel.lineStyle(3 + glowPulse * 2, 0x00ff66, 0.7 + glowPulse * 0.3);
      this.freeSpinsPanel.drawRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 20);
      this.freeSpinsPanel.endFill();
      this.freeSpinsPanel.beginFill(0x00ff66, glowPulse * 0.05);
      this.freeSpinsPanel.drawRoundedRect(-panelW / 2 + 4, -panelH / 2 + 4, panelW - 8, panelH - 8, 16);
      this.freeSpinsPanel.endFill();
    }

    // ---- Spin text bounce ----
    if (this.counterBounceFrame > 0) {
      const t      = 1 - this.counterBounceFrame / FS_COUNTER_BOUNCE_FRAMES;
      const bounce = Math.sin(t * Math.PI) * 0.35;
      this.spinText.scale.set(1 + bounce);
      this.counterBounceFrame--;
    } else if (this.spinText.scale.x !== 1) {
      this.spinText.scale.set(1);
    }

    // ---- Win banner sparkle + entry animation ----
    if (this.winBannerAnimating && this.winBannerAmtText) {
      this.winBannerEntryFrame++;
      const t = Math.min(1, this.winBannerEntryFrame / 8);
      const s = 0.8 + 0.2 * easeOutCubic(t);
      this.winBannerAmtText.scale.set(s);
      if (t >= 1) this.winBannerAnimating = false;
    }

    if (this.winBannerSparkleGfx) {
      this.winBannerSparkleGfx.clear();
      // Pulse alpha for sparkle dots
      const sparkleAlpha = 0.4 + (Math.sin(this.frame * 0.12) + 1) * 0.3;
      this.winBannerSparkleGfx.beginFill(0xffd700, sparkleAlpha);
      // Positions are stored via tag data, draw at fixed offsets
      const sg = this.winBannerSparkleGfx;
      const positions = (sg as any).__sparklePositions as { x: number; y: number }[] | undefined;
      if (positions) {
        for (const p of positions) {
          sg.drawCircle(p.x, p.y, 3);
        }
      }
      sg.endFill();
    }
  }

  // ================================================================
  //  Public API
  // ================================================================

  setBalance(amount: number): void {
    this.balanceValue.text = `R$ ${amount.toFixed(2)}`;
  }

  setBet(amount: number): void {
    this.betDisplayTxt.text = `R$ ${amount.toFixed(2)}`;
    const DISP_W = 118;
    const dispX  = (GAME_WIDTH - (46 + 8 + DISP_W + 8 + 46 + 8 + 90)) / 2 + 46 + 8;
    this.betDisplayTxt.x = dispX + DISP_W / 2 - this.betDisplayTxt.width / 2;
  }

  setWin(amount: number): void {
    this.winValue.text = amount > 0 ? `R$ ${amount.toFixed(2)}` : 'R$ 0.00';
  }

  setSpinEnabled(enabled: boolean): void {
    this._spinEnabled = enabled;
    this.drawSpinButton(!enabled);
    this.spinButton.alpha = enabled ? 1 : 0.7;
    this.spinText.text    = enabled ? 'GIRAR' : '...';
    this.spinText.x       = 50 - this.spinText.width  / 2;
    this.spinText.y       = 50 - this.spinText.height / 2;
  }

  setSpinText(text: string, bounce = false): void {
    this.spinText.text = text;
    this.spinText.x    = 50 - this.spinText.width  / 2;
    this.spinText.y    = 50 - this.spinText.height / 2;
    if (bounce) this.counterBounceFrame = FS_COUNTER_BOUNCE_FRAMES;
  }

  setMuted(muted: boolean): void {
    this._muted = muted;
    if (this.muteNavTxt) {
      this.muteNavTxt.text = muted ? '🔇' : '🔊';
      // Active state for mute nav button
      const glow = this.navGlowLayers.get('SOM');
      if (glow) glow.visible = muted;
      if (muted) {
        this.muteNavBg.clear();
        this.muteNavBg.beginFill(0x1a0044, 0.95);
        this.muteNavBg.lineStyle(1, 0x9900ff, 1);
        this.muteNavBg.drawRoundedRect(0, 0, 52, 36, 4);
        this.muteNavBg.endFill();
      } else {
        this.muteNavBg.clear();
        this.muteNavBg.beginFill(0x0a0020, 0.88);
        this.muteNavBg.lineStyle(1, 0x4400aa, 0.7);
        this.muteNavBg.drawRoundedRect(0, 0, 52, 36, 4);
        this.muteNavBg.endFill();
      }
    }
    this.settingsPanel.syncMuted(muted);
  }

  setTurboActive(turbo: boolean): void {
    this._turbo = turbo;
    this.drawTurboButton(turbo);
    this.settingsPanel.syncTurbo(turbo);
  }

  setAutoplayDisplay(active: boolean, count: number): void {
    this.drawAutoButton(active, count);
  }

  addSpinHistoryEntry(entry: SpinHistoryEntry): void {
    this.settingsPanel.addHistoryEntry(entry);
  }

  showFreeSpinsOverlay(count: number, multiplier: number): void {
    this.freeSpinsCountText.text = `${count} rodadas × ${multiplier}×`;
    this.freeSpinsCountText.x    = -this.freeSpinsCountText.width / 2;
    this.freeSpinsOverlay.visible = true;
    this.freeSpinsOverlay.scale.set(0.25);
    this.freeSpinsOverlay.alpha   = 0;
    this.overlayAnimating  = true;
    this.overlayAnimFrame  = 0;

    // Spawn 50 neon particles from center for entry burst
    const neonColors = [0xffd700, 0xff00aa, 0x00aaff, 0x00ffcc];
    this.fsParticles = [];
    for (let i = 0; i < 50; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 5;
      this.fsParticles.push({
        x: 0, y: 0,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: 40 + Math.floor(Math.random() * 30),
        color: neonColors[Math.floor(Math.random() * neonColors.length)],
        size: 3 + Math.random() * 4,
      });
    }

    // Activate scan-line and glow pulse
    this.fsScanLineFrame = 0;
    this.fsScanLineActive = true;
    this.fsGlowPulseActive = true;
  }

  hideFreeSpinsOverlay(): void {
    this.freeSpinsOverlay.visible = false;
    this.overlayAnimating = false;
    this.fsParticles = [];
    this.fsScanLineActive = false;
    this.fsGlowPulseActive = false;
  }

  // ================================================================
  //  Win banner — angular panel with sparkle dots and animated text
  // ================================================================

  showBigWinBanner(amount: number, bet = 1): void {
    const existing = this.container.getChildByName('winBanner');
    if (existing) this.container.removeChild(existing);

    const isMega  = amount >= bet * 50;
    const isBig   = amount >= bet * 10;
    const bannerH = isMega ? 160 : 120;
    const bannerY = GAME_HEIGHT * 0.28;
    const angleW  = 30;

    const banner = new PIXI.Container();
    banner.name = 'winBanner';

    // Angular panel background with angled ends
    const bg = new PIXI.Graphics();
    bg.beginFill(0x000000, isMega ? 0.85 : 0.72);
    if (isMega) bg.lineStyle(3, 0xffd700, 1);
    bg.drawPolygon([
      angleW,               bannerY,
      GAME_WIDTH - angleW,  bannerY,
      GAME_WIDTH,           bannerY + bannerH / 2,
      GAME_WIDTH - angleW,  bannerY + bannerH,
      angleW,               bannerY + bannerH,
      0,                    bannerY + bannerH / 2,
    ]);
    bg.endFill();
    banner.addChild(bg);

    // Sparkle dots on both angled ends
    const sparkleGfx = new PIXI.Graphics();
    const sparklePositions = [
      // Left end
      { x: angleW * 0.5, y: bannerY + bannerH * 0.3 },
      { x: angleW * 0.3, y: bannerY + bannerH * 0.5 },
      { x: angleW * 0.5, y: bannerY + bannerH * 0.7 },
      // Right end
      { x: GAME_WIDTH - angleW * 0.5, y: bannerY + bannerH * 0.3 },
      { x: GAME_WIDTH - angleW * 0.3, y: bannerY + bannerH * 0.5 },
      { x: GAME_WIDTH - angleW * 0.5, y: bannerY + bannerH * 0.7 },
    ];
    (sparkleGfx as any).__sparklePositions = sparklePositions;
    sparkleGfx.beginFill(0xffd700, 0.7);
    for (const p of sparklePositions) {
      sparkleGfx.drawCircle(p.x, p.y, 3);
    }
    sparkleGfx.endFill();
    banner.addChild(sparkleGfx);
    this.winBannerSparkleGfx = sparkleGfx;

    // Tier label
    const tier = isMega ? '💎 MEGA WIN! 💎' : isBig ? '🏆 BIG WIN! 🏆' : '✨ VOCÊ GANHOU!';
    const tSz  = isMega ? 38 : isBig ? 32 : 26;
    const lbl  = new PIXI.Text(tier, {
      ...TEXT_STYLE_WIN, fontSize: tSz,
      fill: isMega ? 0xffd700 : 0xffffff,
    } as Partial<PIXI.ITextStyle>);
    lbl.x = GAME_WIDTH / 2 - lbl.width / 2;
    lbl.y = bannerY + 12;
    banner.addChild(lbl);

    // Win amount text — scale-up entry animation + gold drop shadow
    const amt = new PIXI.Text(`R$ ${amount.toFixed(2)}`, {
      ...TEXT_STYLE_WIN, fontSize: isMega ? 46 : isBig ? 38 : 30,
      dropShadowColor: 0xffd700, dropShadowBlur: 12, dropShadowDistance: 2,
    } as Partial<PIXI.ITextStyle>);
    amt.anchor.set(0.5, 0);
    amt.x = GAME_WIDTH / 2;
    amt.y = bannerY + lbl.height + 14;
    amt.scale.set(0.8); // start small, animate to 1.0
    banner.addChild(amt);

    this.winBannerAmtText = amt;
    this.winBannerEntryFrame = 0;
    this.winBannerAnimating = true;

    this.container.addChild(banner);

    const ms = isMega ? 4000 : isBig ? 3000 : 2000;
    setTimeout(() => {
      if (this.container.getChildByName('winBanner')) {
        this.container.removeChild(banner);
        this.winBannerSparkleGfx = null;
        this.winBannerAmtText = null;
        this.winBannerAnimating = false;
      }
    }, ms);
  }

  get turboMode(): boolean { return this._turbo; }
}

// ---- Helper functions ----

function makeIconButton(icon: string, bgColor: number, onClick: () => void): PIXI.Container {
  const btn = new PIXI.Container();
  const bg  = new PIXI.Graphics();
  bg.beginFill(bgColor, 0.85);
  bg.lineStyle(2, 0x8844cc, 1);
  bg.drawRoundedRect(0, 0, 46, 48, 10);
  bg.endFill();
  btn.addChild(bg);

  const txt = new PIXI.Text(icon, {
    fontFamily: 'Arial', fontSize: 24, fill: 0xffffff, fontWeight: 'bold',
  });
  txt.x = 23 - txt.width / 2;
  txt.y = 24 - txt.height / 2;
  btn.addChild(txt);

  btn.interactive = true;
  btn.cursor = 'pointer';
  btn.on('pointerdown', onClick);
  btn.on('pointerover', () => { bg.alpha = 1.0; });
  btn.on('pointerout',  () => { bg.alpha = 0.85; });
  return btn;
}
