// Game UI — header (balance, bet), footer (spin button, bet controls), free spins overlay
// All pure PixiJS — no DOM elements

import * as PIXI from 'pixi.js';
import {
  GAME_WIDTH, GAME_HEIGHT, BET_OPTIONS, DEFAULT_BET_INDEX,
  REEL_AREA_TOP, REEL_AREA_HEIGHT,
} from '../config';

const TEXT_STYLE_LABEL: Partial<PIXI.ITextStyle> = {
  fontFamily: 'Arial',
  fontSize: 12,
  fill: 0xaaaaaa,
  fontWeight: 'bold',
};

const TEXT_STYLE_VALUE: Partial<PIXI.ITextStyle> = {
  fontFamily: 'Arial',
  fontSize: 20,
  fill: 0xffd700,
  fontWeight: 'bold',
  dropShadow: true,
  dropShadowDistance: 1,
  dropShadowColor: 0x000000,
};

const TEXT_STYLE_WIN: Partial<PIXI.ITextStyle> = {
  fontFamily: 'Arial',
  fontSize: 28,
  fill: 0xffd700,
  fontWeight: 'bold',
  stroke: 0x000000,
  strokeThickness: 4,
  dropShadow: true,
  dropShadowDistance: 3,
  dropShadowColor: 0xff6600,
};

export type UICallback = {
  onSpin: () => void;
  onBetUp: () => void;
  onBetDown: () => void;
  onToggleMute: () => void;
};

export class GameUI {
  readonly container: PIXI.Container;

  // Header
  private balanceLabel: PIXI.Text;
  private balanceValue: PIXI.Text;
  private betLabel: PIXI.Text;
  private betValue: PIXI.Text;
  private winLabel: PIXI.Text;
  private winValue: PIXI.Text;

  // Footer
  private spinButton: PIXI.Container;
  private spinBg: PIXI.Graphics;
  private spinText: PIXI.Text;
  private betDownBtn: PIXI.Container;
  private betUpBtn: PIXI.Container;
  private muteBtn: PIXI.Container;

  // Free spins overlay
  private freeSpinsOverlay: PIXI.Container;
  private freeSpinsCountText: PIXI.Text;

  private _spinEnabled = true;
  private _muted = false;

  constructor(private readonly callbacks: UICallback) {
    this.container = new PIXI.Container();
    this.buildHeader();
    this.buildFooter();
    this.buildFreeSpinsOverlay();

    // Wire text placeholders
    this.balanceLabel = this.balanceLabel!;
    this.balanceValue = this.balanceValue!;
  }

  private buildHeader(): void {
    const headerBg = new PIXI.Graphics();
    headerBg.beginFill(0x0a0020, 0.9);
    headerBg.drawRoundedRect(0, 0, GAME_WIDTH, REEL_AREA_TOP - 8, 12);
    headerBg.endFill();
    headerBg.lineStyle(2, 0x440088, 1);
    headerBg.drawRoundedRect(0, 0, GAME_WIDTH, REEL_AREA_TOP - 8, 12);
    this.container.addChild(headerBg);

    // Title
    const title = new PIXI.Text('🎭 CARNAVAL SLOTS', {
      fontFamily: 'Arial',
      fontSize: 22,
      fill: 0xffd700,
      fontWeight: 'bold',
      stroke: 0x440088,
      strokeThickness: 3,
    });
    title.x = GAME_WIDTH / 2 - title.width / 2;
    title.y = 10;
    this.container.addChild(title);

    // Balance panel
    this.balanceLabel = new PIXI.Text('SALDO', TEXT_STYLE_LABEL);
    this.balanceLabel.x = 20;
    this.balanceLabel.y = 50;
    this.container.addChild(this.balanceLabel);

    this.balanceValue = new PIXI.Text('R$ 0.00', TEXT_STYLE_VALUE);
    this.balanceValue.x = 20;
    this.balanceValue.y = 64;
    this.container.addChild(this.balanceValue);

    // Bet panel
    this.betLabel = new PIXI.Text('APOSTA', TEXT_STYLE_LABEL);
    this.betLabel.x = GAME_WIDTH / 2 - 40;
    this.betLabel.y = 50;
    this.container.addChild(this.betLabel);

    this.betValue = new PIXI.Text('R$ 1.00', TEXT_STYLE_VALUE);
    this.betValue.x = GAME_WIDTH / 2 - 40;
    this.betValue.y = 64;
    this.container.addChild(this.betValue);

    // Win panel
    this.winLabel = new PIXI.Text('GANHOS', TEXT_STYLE_LABEL);
    this.winLabel.x = GAME_WIDTH - 130;
    this.winLabel.y = 50;
    this.container.addChild(this.winLabel);

    this.winValue = new PIXI.Text('R$ 0.00', TEXT_STYLE_VALUE);
    this.winValue.x = GAME_WIDTH - 130;
    this.winValue.y = 64;
    this.container.addChild(this.winValue);
  }

  private buildFooter(): void {
    const footerY = REEL_AREA_TOP + REEL_AREA_HEIGHT + 16;
    const footerH = GAME_HEIGHT - footerY - 8;

    const footerBg = new PIXI.Graphics();
    footerBg.beginFill(0x0a0020, 0.9);
    footerBg.drawRoundedRect(0, footerY, GAME_WIDTH, footerH, 12);
    footerBg.endFill();
    footerBg.lineStyle(2, 0x440088, 1);
    footerBg.drawRoundedRect(0, footerY, GAME_WIDTH, footerH, 12);
    this.container.addChild(footerBg);

    const centerY = footerY + footerH / 2;

    // Bet down button
    this.betDownBtn = makeIconButton('−', 0x440088, () => this.callbacks.onBetDown());
    this.betDownBtn.x = GAME_WIDTH / 2 - 140;
    this.betDownBtn.y = centerY - 25;
    this.container.addChild(this.betDownBtn);

    // Bet up button
    this.betUpBtn = makeIconButton('+', 0x440088, () => this.callbacks.onBetUp());
    this.betUpBtn.x = GAME_WIDTH / 2 + 90;
    this.betUpBtn.y = centerY - 25;
    this.container.addChild(this.betUpBtn);

    // SPIN button
    this.spinButton  = new PIXI.Container();
    this.spinBg      = new PIXI.Graphics();
    this.spinText    = new PIXI.Text('GIRAR', {
      fontFamily: 'Arial',
      fontSize: 22,
      fill: 0xffffff,
      fontWeight: 'bold',
      stroke: 0x000000,
      strokeThickness: 3,
    });

    this.drawSpinButton(false);
    this.spinText.x = 50 - this.spinText.width / 2;
    this.spinText.y = 50 - this.spinText.height / 2;
    this.spinButton.addChild(this.spinBg);
    this.spinButton.addChild(this.spinText);
    this.spinButton.x = GAME_WIDTH / 2 - 50;
    this.spinButton.y = centerY - 50;
    this.spinButton.interactive = true;
    this.spinButton.cursor = 'pointer';
    this.spinButton.on('pointerdown', () => {
      if (this._spinEnabled) this.callbacks.onSpin();
    });
    this.container.addChild(this.spinButton);

    // Mute button
    this.muteBtn = makeIconButton('🔊', 0x222244, () => {
      this._muted = !this._muted;
      this.updateMuteIcon();
      this.callbacks.onToggleMute();
    });
    this.muteBtn.x = GAME_WIDTH - 56;
    this.muteBtn.y = centerY - 25;
    this.container.addChild(this.muteBtn);
  }

  private drawSpinButton(spinning: boolean): void {
    const g = this.spinBg;
    g.clear();
    const color  = spinning ? 0x880000 : 0xcc0000;
    const border = spinning ? 0x440000 : 0xff4444;
    // Outer glow
    g.beginFill(border, 0.4);
    g.drawCircle(50, 50, 56);
    g.endFill();
    // Main circle
    g.beginFill(color);
    g.lineStyle(3, border, 1);
    g.drawCircle(50, 50, 50);
    g.endFill();
    // Inner gradient ring
    g.lineStyle(2, 0xffffff, 0.15);
    g.drawCircle(50, 50, 40);
  }

  private buildFreeSpinsOverlay(): void {
    this.freeSpinsOverlay = new PIXI.Container();
    this.freeSpinsOverlay.visible = false;

    const bg = new PIXI.Graphics();
    bg.beginFill(0x000000, 0.85);
    bg.drawRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    bg.endFill();
    this.freeSpinsOverlay.addChild(bg);

    const titleText = new PIXI.Text('🎉 RODADAS GRÁTIS! 🎉', {
      fontFamily: 'Arial',
      fontSize: 36,
      fill: 0xffd700,
      fontWeight: 'bold',
      stroke: 0x000000,
      strokeThickness: 5,
      align: 'center',
    });
    titleText.x = GAME_WIDTH / 2 - titleText.width / 2;
    titleText.y = GAME_HEIGHT / 2 - 80;
    this.freeSpinsOverlay.addChild(titleText);

    this.freeSpinsCountText = new PIXI.Text('10 rodadas × 3x', {
      fontFamily: 'Arial',
      fontSize: 28,
      fill: 0xffffff,
      fontWeight: 'bold',
      align: 'center',
    });
    this.freeSpinsCountText.x = GAME_WIDTH / 2 - this.freeSpinsCountText.width / 2;
    this.freeSpinsCountText.y = GAME_HEIGHT / 2 - 20;
    this.freeSpinsOverlay.addChild(this.freeSpinsCountText);

    const tapText = new PIXI.Text('Toque para continuar', {
      fontFamily: 'Arial',
      fontSize: 18,
      fill: 0xaaaaaa,
      align: 'center',
    });
    tapText.x = GAME_WIDTH / 2 - tapText.width / 2;
    tapText.y = GAME_HEIGHT / 2 + 40;
    this.freeSpinsOverlay.addChild(tapText);

    this.freeSpinsOverlay.interactive = true;
    this.freeSpinsOverlay.on('pointerdown', () => {
      this.hideFreeSpinsOverlay();
    });

    this.container.addChild(this.freeSpinsOverlay);
  }

  // ---- Public API ----

  setBalance(amount: number): void {
    this.balanceValue.text = `R$ ${amount.toFixed(2)}`;
  }

  setBet(amount: number): void {
    this.betValue.text = `R$ ${amount.toFixed(2)}`;
  }

  setWin(amount: number): void {
    this.winValue.text = amount > 0 ? `R$ ${amount.toFixed(2)}` : 'R$ 0.00';
    if (amount > 0) {
      this.winValue.style.fill = 0xffd700;
    }
  }

  setSpinEnabled(enabled: boolean): void {
    this._spinEnabled = enabled;
    this.drawSpinButton(!enabled);
    this.spinButton.alpha = enabled ? 1 : 0.6;
    this.spinText.text    = enabled ? 'GIRAR' : '...';
  }

  setSpinText(text: string): void {
    this.spinText.text = text;
    this.spinText.x    = 50 - this.spinText.width / 2;
    this.spinText.y    = 50 - this.spinText.height / 2;
  }

  showFreeSpinsOverlay(count: number, multiplier: number): void {
    this.freeSpinsCountText.text = `${count} rodadas × ${multiplier}x`;
    this.freeSpinsCountText.x    = GAME_WIDTH / 2 - this.freeSpinsCountText.width / 2;
    this.freeSpinsOverlay.visible = true;
  }

  hideFreeSpinsOverlay(): void {
    this.freeSpinsOverlay.visible = false;
  }

  showBigWinBanner(amount: number): void {
    const existing = this.container.getChildByName('bigWinBanner');
    if (existing) this.container.removeChild(existing);

    const banner = new PIXI.Container();
    banner.name = 'bigWinBanner';

    const bg = new PIXI.Graphics();
    bg.beginFill(0x000000, 0.7);
    bg.drawRect(0, GAME_HEIGHT * 0.3, GAME_WIDTH, 120);
    bg.endFill();
    banner.addChild(bg);

    const label = amount >= 500 ? '💎 MEGA WIN! 💎' : amount >= 100 ? '🏆 BIG WIN! 🏆' : '✨ WIN!';
    const labelText = new PIXI.Text(label, {
      ...TEXT_STYLE_WIN,
      fontSize: 36,
    });
    labelText.x = GAME_WIDTH / 2 - labelText.width / 2;
    labelText.y = GAME_HEIGHT * 0.3 + 10;
    banner.addChild(labelText);

    const amountText = new PIXI.Text(`R$ ${amount.toFixed(2)}`, {
      ...TEXT_STYLE_WIN,
      fontSize: 44,
    });
    amountText.x = GAME_WIDTH / 2 - amountText.width / 2;
    amountText.y = GAME_HEIGHT * 0.3 + 60;
    banner.addChild(amountText);

    this.container.addChild(banner);

    // Auto-remove after 3s
    setTimeout(() => {
      if (this.container.getChildByName('bigWinBanner')) {
        this.container.removeChild(banner);
      }
    }, 3000);
  }

  private updateMuteIcon(): void {
    const btn   = this.muteBtn;
    const label = btn.getChildAt(1) as PIXI.Text;
    label.text  = this._muted ? '🔇' : '🔊';
  }
}

function makeIconButton(icon: string, bgColor: number, onClick: () => void): PIXI.Container {
  const btn = new PIXI.Container();

  const bg = new PIXI.Graphics();
  bg.beginFill(bgColor, 0.8);
  bg.lineStyle(2, 0x8844cc, 1);
  bg.drawRoundedRect(0, 0, 50, 50, 10);
  bg.endFill();
  btn.addChild(bg);

  const text = new PIXI.Text(icon, {
    fontFamily: 'Arial',
    fontSize: 22,
    fill: 0xffffff,
    fontWeight: 'bold',
  });
  text.x = 25 - text.width / 2;
  text.y = 25 - text.height / 2;
  btn.addChild(text);

  btn.interactive = true;
  btn.cursor      = 'pointer';
  btn.on('pointerdown', onClick);
  btn.on('pointerover', () => { bg.alpha = 1; });
  btn.on('pointerout',  () => { bg.alpha = 0.8; });

  return btn;
}
