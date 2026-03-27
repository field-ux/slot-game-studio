// SettingsPanel — sound toggle, turbo mode, spin history
import * as PIXI from 'pixi.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config';

export interface SpinHistoryEntry {
  bet: number;
  win: number;
}

const MAX_HISTORY = 10;

interface ToggleWidget {
  setBg:   PIXI.Graphics;
  knob:    PIXI.Graphics;
  x:       number;
  y:       number;
  draw:    (on: boolean) => void;
}

export class SettingsPanel {
  readonly container: PIXI.Container;

  private muteWidget!:  ToggleWidget;
  private turboWidget!: ToggleWidget;
  private historyList!: PIXI.Container;
  private history: SpinHistoryEntry[] = [];

  onMuteToggle?:  (muted: boolean) => void;
  onTurboToggle?: (turbo: boolean) => void;

  private _muted = false;
  private _turbo = false;

  constructor() {
    this.container = new PIXI.Container();
    this.container.visible = false;
    this.build();
  }

  private build(): void {
    const bd = new PIXI.Graphics();
    bd.beginFill(0x000000, 0.93);
    bd.drawRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    bd.endFill();
    bd.interactive = true;
    this.container.addChild(bd);

    const panel = new PIXI.Graphics();
    panel.beginFill(0x080020, 1);
    panel.lineStyle(2, 0x886600, 1);
    panel.drawRoundedRect(12, 8, GAME_WIDTH - 24, GAME_HEIGHT - 16, 14);
    panel.endFill();
    this.container.addChild(panel);

    const accent = new PIXI.Graphics();
    accent.beginFill(0xffd700, 0.7);
    accent.drawRect(12, 8, GAME_WIDTH - 24, 3);
    accent.endFill();
    this.container.addChild(accent);

    const title = new PIXI.Text('CONFIGURAÇÕES', {
      fontFamily: 'Arial', fontSize: 18,
      fill: 0xffd700, fontWeight: 'bold', letterSpacing: 2,
    });
    title.x = GAME_WIDTH / 2 - title.width / 2;
    title.y = 19;
    this.container.addChild(title);

    const closeBtn = makeCloseBtn(() => this.hide());
    closeBtn.x = GAME_WIDTH - 58;
    closeBtn.y = 14;
    this.container.addChild(closeBtn);

    const hr = new PIXI.Graphics();
    hr.lineStyle(1, 0x886600, 0.6);
    hr.moveTo(20, 54);
    hr.lineTo(GAME_WIDTH - 20, 54);
    this.container.addChild(hr);

    let y = 68;

    // Sound toggle
    this.muteWidget = this.buildToggleRow(y, 'SOM DO JOGO', '🔊 Sons dos carretéis, vitórias e bônus', () => {
      this._muted = !this._muted;
      this.muteWidget.draw(!this._muted);
      this.onMuteToggle?.(this._muted);
    });
    y += 76;

    // Turbo toggle
    this.turboWidget = this.buildToggleRow(y, '⚡ MODO TURBO', 'Animações aceleradas — giros mais rápidos', () => {
      this._turbo = !this._turbo;
      this.turboWidget.draw(this._turbo);
      this.onTurboToggle?.(this._turbo);
    });
    y += 76;

    y += 8;

    // History header
    const histTitle = new PIXI.Text('ÚLTIMAS RODADAS', {
      fontFamily: 'Arial', fontSize: 14, fill: 0xcccccc, fontWeight: 'bold',
    });
    histTitle.x = 28;
    histTitle.y = y;
    this.container.addChild(histTitle);

    const maxNote = new PIXI.Text(`(máx. ${MAX_HISTORY})`, {
      fontFamily: 'Arial', fontSize: 10, fill: 0x555566,
    });
    maxNote.x = GAME_WIDTH - 28 - maxNote.width;
    maxNote.y = y + 4;
    this.container.addChild(maxNote);

    y += 26;

    // Column headers
    for (const [x, lbl] of [[28, '#'], [70, 'APOSTA'], [220, 'GANHOS'], [350, 'RESULTADO']] as [number, string][]) {
      const h = new PIXI.Text(lbl, { fontFamily: 'Arial', fontSize: 10, fill: 0x666688, fontWeight: 'bold' });
      h.x = x;
      h.y = y;
      this.container.addChild(h);
    }

    y += 18;

    const histSep = new PIXI.Graphics();
    histSep.lineStyle(1, 0x443300, 0.6);
    histSep.moveTo(20, y);
    histSep.lineTo(GAME_WIDTH - 20, y);
    this.container.addChild(histSep);

    y += 6;

    this.historyList = new PIXI.Container();
    this.historyList.y = y;
    this.container.addChild(this.historyList);

    this.renderHistory();
  }

  private buildToggleRow(
    y: number,
    label: string,
    description: string,
    onToggle: () => void,
  ): ToggleWidget {
    const ROW_H    = 64;
    const TOGGLE_X = GAME_WIDTH - 110;
    const TOGGLE_Y = y + (ROW_H - 32) / 2;

    const rowBg = new PIXI.Graphics();
    rowBg.beginFill(0xffffff, 0.03);
    rowBg.lineStyle(1, 0x444444, 0.35);
    rowBg.drawRoundedRect(18, y, GAME_WIDTH - 36, ROW_H, 10);
    rowBg.endFill();
    this.container.addChild(rowBg);

    const labelTxt = new PIXI.Text(label, {
      fontFamily: 'Arial', fontSize: 15, fill: 0xffffff, fontWeight: 'bold',
    });
    labelTxt.x = 32;
    labelTxt.y = y + 10;
    this.container.addChild(labelTxt);

    const descTxt = new PIXI.Text(description, {
      fontFamily: 'Arial', fontSize: 11, fill: 0x888888,
    });
    descTxt.x = 32;
    descTxt.y = y + 32;
    this.container.addChild(descTxt);

    // Toggle background
    const setBg = new PIXI.Graphics();
    this.container.addChild(setBg);

    // Toggle knob
    const knob = new PIXI.Graphics();
    knob.beginFill(0xffffff, 1);
    knob.drawCircle(0, 0, 12);
    knob.endFill();
    this.container.addChild(knob);

    const draw = (on: boolean) => {
      setBg.clear();
      setBg.beginFill(on ? 0x00aa44 : 0x222244, 1);
      setBg.lineStyle(1, on ? 0x00ff66 : 0x4444aa, 0.8);
      setBg.drawRoundedRect(TOGGLE_X, TOGGLE_Y, 64, 32, 16);
      setBg.endFill();
      knob.x = on ? TOGGLE_X + 52 : TOGGLE_X + 16;
      knob.y = TOGGLE_Y + 16;
    };

    draw(false); // default off

    // Hit area for toggle
    const hit = new PIXI.Graphics();
    hit.beginFill(0xffffff, 0);
    hit.drawRoundedRect(TOGGLE_X - 4, TOGGLE_Y - 4, 72, 40, 20);
    hit.endFill();
    hit.interactive = true;
    hit.cursor = 'pointer';
    hit.on('pointerdown', onToggle);
    this.container.addChild(hit);

    return { setBg, knob, x: TOGGLE_X, y: TOGGLE_Y, draw };
  }

  private renderHistory(): void {
    this.historyList.removeChildren();

    if (this.history.length === 0) {
      const emptyTxt = new PIXI.Text('Nenhuma rodada ainda.', {
        fontFamily: 'Arial', fontSize: 12, fill: 0x555566,
      });
      emptyTxt.x = GAME_WIDTH / 2 - emptyTxt.width / 2;
      emptyTxt.y = 20;
      this.historyList.addChild(emptyTxt);
      return;
    }

    const ROW_H = 34;

    for (let i = 0; i < this.history.length; i++) {
      const entry = this.history[i];
      const rowY  = i * ROW_H;
      const net   = entry.win - entry.bet;

      if (i % 2 === 0) {
        const rbg = new PIXI.Graphics();
        rbg.beginFill(0xffffff, 0.025);
        rbg.drawRoundedRect(18, rowY, GAME_WIDTH - 36, ROW_H - 2, 4);
        rbg.endFill();
        this.historyList.addChild(rbg);
      }

      const numTxt = new PIXI.Text(`${this.history.length - i}`, {
        fontFamily: 'Arial', fontSize: 11, fill: 0x555577,
      });
      numTxt.x = 28;
      numTxt.y = rowY + 11;
      this.historyList.addChild(numTxt);

      const betTxt = new PIXI.Text(`R$ ${entry.bet.toFixed(2)}`, {
        fontFamily: 'Arial', fontSize: 12, fill: 0xcccccc,
      });
      betTxt.x = 70;
      betTxt.y = rowY + 10;
      this.historyList.addChild(betTxt);

      const winTxt = new PIXI.Text(
        entry.win > 0 ? `R$ ${entry.win.toFixed(2)}` : '—',
        {
          fontFamily: 'Arial', fontSize: 12,
          fill: entry.win > 0 ? 0xffd700 : 0x444455,
          fontWeight: entry.win > 0 ? 'bold' : 'normal',
        },
      );
      winTxt.x = 220;
      winTxt.y = rowY + 10;
      this.historyList.addChild(winTxt);

      const netStr = net > 0 ? `+R$ ${net.toFixed(2)}` : `-R$ ${Math.abs(net).toFixed(2)}`;
      const netTxt = new PIXI.Text(netStr, {
        fontFamily: 'Arial', fontSize: 12,
        fill: net > 0 ? 0x44ff88 : 0xff5566,
        fontWeight: 'bold',
      });
      netTxt.x = 350;
      netTxt.y = rowY + 10;
      this.historyList.addChild(netTxt);
    }
  }

  // ---- Public API ----

  addHistoryEntry(entry: SpinHistoryEntry): void {
    this.history.unshift(entry);
    if (this.history.length > MAX_HISTORY) this.history.pop();
    if (this.container.visible) this.renderHistory();
  }

  syncMuted(muted: boolean): void {
    this._muted = muted;
    this.muteWidget.draw(!this._muted); // sound ON = toggle ON
  }

  syncTurbo(turbo: boolean): void {
    this._turbo = turbo;
    this.turboWidget.draw(this._turbo);
  }

  show(): void {
    this.container.visible = true;
    this.renderHistory();
  }

  hide(): void {
    this.container.visible = false;
  }
}

function makeCloseBtn(onClick: () => void): PIXI.Container {
  const btn = new PIXI.Container();
  const bg = new PIXI.Graphics();
  bg.beginFill(0x440000, 0.9);
  bg.lineStyle(1, 0xff4444, 0.6);
  bg.drawRoundedRect(0, 0, 36, 36, 8);
  bg.endFill();
  btn.addChild(bg);

  const txt = new PIXI.Text('✕', {
    fontFamily: 'Arial', fontSize: 18, fill: 0xff6666, fontWeight: 'bold',
  });
  txt.x = 18 - txt.width / 2;
  txt.y = 18 - txt.height / 2;
  btn.addChild(txt);

  btn.interactive = true;
  btn.cursor = 'pointer';
  btn.on('pointerdown', onClick);
  return btn;
}
