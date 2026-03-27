// PaytableScreen — full paytable overlay: prizes, payline diagrams, bonus info
import * as PIXI from 'pixi.js';
import {
  GAME_WIDTH, GAME_HEIGHT,
  SYMBOLS, PAYTABLE, SCATTER_PAYS, PAYLINES,
  FREE_SPINS_COUNT, FREE_SPINS_MULTIPLIER, FREE_SPINS_TRIGGER_COUNT,
} from '../config';

const PANEL_BG   = 0x0d0028;
const BORDER_COL = 0x6600cc;
const GOLD       = 0xffd700;
const WHITE      = 0xffffff;
const GRAY       = 0x888888;

export class PaytableScreen {
  readonly container: PIXI.Container;
  private pages: PIXI.Container[] = [];
  private pageIndex = 0;
  private pageIndicator!: PIXI.Text;

  constructor() {
    this.container = new PIXI.Container();
    this.container.visible = false;
    this.build();
  }

  private build(): void {
    // Backdrop
    const backdrop = new PIXI.Graphics();
    backdrop.beginFill(0x000000, 0.93);
    backdrop.drawRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    backdrop.endFill();
    backdrop.interactive = true;
    this.container.addChild(backdrop);

    // Panel
    const panel = new PIXI.Graphics();
    panel.beginFill(PANEL_BG, 1);
    panel.lineStyle(2, BORDER_COL, 1);
    panel.drawRoundedRect(12, 8, GAME_WIDTH - 24, GAME_HEIGHT - 16, 14);
    panel.endFill();
    this.container.addChild(panel);

    // Gold accent strip
    const accent = new PIXI.Graphics();
    accent.beginFill(GOLD, 0.7);
    accent.drawRect(12, 8, GAME_WIDTH - 24, 3);
    accent.endFill();
    this.container.addChild(accent);

    // Title
    const title = new PIXI.Text('TABELA DE PAGAMENTOS', {
      fontFamily: 'Arial', fontSize: 18,
      fill: GOLD, fontWeight: 'bold', letterSpacing: 2,
    });
    title.x = GAME_WIDTH / 2 - title.width / 2;
    title.y = 19;
    this.container.addChild(title);

    // Close button
    const closeBtn = makeCloseBtn(() => this.hide());
    closeBtn.x = GAME_WIDTH - 58;
    closeBtn.y = 14;
    this.container.addChild(closeBtn);

    // Horizontal rule
    const hr = new PIXI.Graphics();
    hr.lineStyle(1, BORDER_COL, 0.6);
    hr.moveTo(20, 54);
    hr.lineTo(GAME_WIDTH - 20, 54);
    this.container.addChild(hr);

    // Build pages
    this.pages.push(this.buildPrizesPage());
    this.pages.push(this.buildLinesPage());
    this.pages.push(this.buildBonusPage());
    for (const p of this.pages) this.container.addChild(p);

    // Nav footer
    this.buildNavFooter();
    this.showPage(0);
  }

  // ---- Page 1: Prize table ----

  private buildPrizesPage(): PIXI.Container {
    const page = new PIXI.Container();
    const ROW_H    = 56;
    const START_Y  = 100;
    const COL_ICON = 22;
    const COL_NAME = 76;
    const COL_3X   = 300;
    const COL_4X   = 388;
    const COL_5X   = 476;

    // Sub-title
    const sub = new PIXI.Text('MULTIPLICADORES POR COMBINAÇÃO', {
      fontFamily: 'Arial', fontSize: 11, fill: GRAY, letterSpacing: 1,
    });
    sub.x = GAME_WIDTH / 2 - sub.width / 2;
    sub.y = 64;
    page.addChild(sub);

    // Column headers
    for (const [x, label] of [[COL_NAME, 'SÍMBOLO'], [COL_3X, '3×'], [COL_4X, '4×'], [COL_5X, '5×']] as [number, string][]) {
      const h = new PIXI.Text(label, {
        fontFamily: 'Arial', fontSize: 11, fill: GRAY, fontWeight: 'bold',
      });
      h.x = x;
      h.y = START_Y - 18;
      page.addChild(h);
    }

    // Divider
    const sep = new PIXI.Graphics();
    sep.lineStyle(1, BORDER_COL, 0.4);
    sep.moveTo(20, START_Y - 5);
    sep.lineTo(GAME_WIDTH - 20, START_Y - 5);
    page.addChild(sep);

    // Symbol rows (skip scatter — shown on bonus page)
    const regularSyms = SYMBOLS.filter(s => !s.isScatter);
    regularSyms.forEach((sym, idx) => {
      const rowY = START_Y + idx * ROW_H;

      if (idx % 2 === 0) {
        const rowBg = new PIXI.Graphics();
        rowBg.beginFill(WHITE, 0.028);
        rowBg.drawRoundedRect(16, rowY - 4, GAME_WIDTH - 32, ROW_H - 6, 6);
        rowBg.endFill();
        page.addChild(rowBg);
      }

      // Icon
      const iconBg = new PIXI.Graphics();
      iconBg.beginFill(sym.color, 0.85);
      iconBg.lineStyle(1, WHITE, 0.2);
      iconBg.drawRoundedRect(COL_ICON, rowY, 44, 44, 8);
      iconBg.endFill();
      page.addChild(iconBg);

      const iconTxt = new PIXI.Text(sym.label, {
        fontFamily: 'Arial',
        fontSize: sym.isWild ? 10 : 22,
        fill: sym.textColor, fontWeight: 'bold',
      });
      iconTxt.x = COL_ICON + 22 - iconTxt.width / 2;
      iconTxt.y = rowY + 22 - iconTxt.height / 2;
      page.addChild(iconTxt);

      // Name
      const nameTxt = new PIXI.Text(sym.name.toUpperCase(), {
        fontFamily: 'Arial', fontSize: 14, fill: WHITE, fontWeight: 'bold',
      });
      nameTxt.x = COL_NAME;
      nameTxt.y = rowY + 4;
      page.addChild(nameTxt);

      if (sym.isWild) {
        const wildLabel = new PIXI.Text('SUBSTITUI TODOS', {
          fontFamily: 'Arial', fontSize: 10, fill: 0xff8844,
        });
        wildLabel.x = COL_NAME;
        wildLabel.y = rowY + 24;
        page.addChild(wildLabel);
      }

      // Payouts: 3×, 4×, 5× (indices 1,2,3 in PAYTABLE)
      const pays = PAYTABLE[sym.id];
      for (const [colIdx, colX] of [[0, COL_3X], [1, COL_4X], [2, COL_5X]] as [number, number][]) {
        const mult = pays[colIdx + 1];
        const payTxt = new PIXI.Text(mult > 0 ? `${mult}×` : '—', {
          fontFamily: 'Arial', fontSize: 16,
          fill: mult >= 100 ? GOLD : mult > 0 ? 0xffc060 : 0x444466,
          fontWeight: 'bold',
        });
        payTxt.x = colX;
        payTxt.y = rowY + 14;
        page.addChild(payTxt);
      }
    });

    const note = new PIXI.Text('Valores multiplicados pela APOSTA por linha ativa', {
      fontFamily: 'Arial', fontSize: 10, fill: 0x555577,
    });
    note.x = GAME_WIDTH / 2 - note.width / 2;
    note.y = START_Y + regularSyms.length * ROW_H + 8;
    page.addChild(note);

    return page;
  }

  // ---- Page 2: Payline diagrams ----

  private buildLinesPage(): PIXI.Container {
    const page = new PIXI.Container();

    const sub = new PIXI.Text('20 LINHAS DE PAGAMENTO ATIVAS', {
      fontFamily: 'Arial', fontSize: 11, fill: GRAY, letterSpacing: 1,
    });
    sub.x = GAME_WIDTH / 2 - sub.width / 2;
    sub.y = 64;
    page.addChild(sub);

    const CELL_W  = 10;
    const CELL_H  = 8;
    const CELL_G  = 1;
    const GRID_W  = 5 * CELL_W + 4 * CELL_G;  // 54
    const GRID_H  = 3 * CELL_H + 2 * CELL_G;  // 26
    const SECT_H  = GRID_H + 16;               // grid + label
    const COLS    = 4;
    const SECT_W  = (GAME_WIDTH - 32) / COLS;
    const START_X = 16;
    const START_Y = 86;
    const ROW_GAP = 10;

    for (let i = 0; i < PAYLINES.length; i++) {
      const pl  = PAYLINES[i];
      const col = i % COLS;
      const row = Math.floor(i / COLS);

      const sx   = START_X + col * SECT_W;
      const sy   = START_Y + row * (SECT_H + ROW_GAP);
      const gridX = sx + (SECT_W - GRID_W) / 2;

      // Grid border
      const border = new PIXI.Graphics();
      border.beginFill(0x06001a, 0.9);
      border.lineStyle(1, pl.color, 0.45);
      border.drawRoundedRect(gridX - 2, sy - 2, GRID_W + 4, GRID_H + 4, 3);
      border.endFill();
      page.addChild(border);

      // Cells
      for (let reel = 0; reel < 5; reel++) {
        for (let r = 0; r < 3; r++) {
          const cx = gridX + reel * (CELL_W + CELL_G);
          const cy = sy + r * (CELL_H + CELL_G);
          const active = pl.rows[reel] === r;

          const cell = new PIXI.Graphics();
          cell.beginFill(active ? pl.color : 0x1a0044, active ? 0.9 : 0.45);
          cell.drawRect(cx, cy, CELL_W, CELL_H);
          cell.endFill();
          page.addChild(cell);
        }
      }

      // Line number
      const numTxt = new PIXI.Text(`${pl.id}`, {
        fontFamily: 'Arial', fontSize: 10, fill: pl.color, fontWeight: 'bold',
      });
      numTxt.x = gridX + GRID_W / 2 - numTxt.width / 2;
      numTxt.y = sy + GRID_H + 3;
      page.addChild(numTxt);
    }

    return page;
  }

  // ---- Page 3: Bonus/special symbols ----

  private buildBonusPage(): PIXI.Container {
    const page = new PIXI.Container();

    const sub = new PIXI.Text('SÍMBOLOS ESPECIAIS & BÔNUS', {
      fontFamily: 'Arial', fontSize: 11, fill: GRAY, letterSpacing: 1,
    });
    sub.x = GAME_WIDTH / 2 - sub.width / 2;
    sub.y = 64;
    page.addChild(sub);

    let y = 84;

    y = this.addBonusSection(page, y, {
      icon: 'WILD', iconColor: 0xcc0000, titleColor: 0xff7755,
      title: 'WILD — SÍMBOLO CURINGA',
      lines: [
        'Substitui qualquer símbolo regular nas linhas',
        'Não substitui o símbolo Bônus (Scatter)',
        `3× WILD = ${PAYTABLE[7][1]}× a aposta por linha`,
        `4× WILD = ${PAYTABLE[7][2]}× a aposta por linha`,
        `5× WILD = ${PAYTABLE[7][3]}× a aposta por linha`,
      ],
      borderColor: 0xcc0000,
    });

    y += 10;

    y = this.addBonusSection(page, y, {
      icon: 'BÔNUS', iconColor: 0x4400cc, titleColor: 0xaa55ff,
      title: 'BÔNUS — SCATTER',
      lines: [
        'Paga em QUALQUER posição nos carretéis',
        `3× Bônus = ${SCATTER_PAYS[3]}× aposta total`,
        `4× Bônus = ${SCATTER_PAYS[4]}× aposta total`,
        `5× Bônus = ${SCATTER_PAYS[5]}× aposta total`,
        `3+ Bônus ativa as Rodadas Grátis`,
      ],
      borderColor: 0x6600cc,
    });

    y += 10;

    this.addBonusSection(page, y, {
      icon: '🎉', iconColor: 0x006633, titleColor: 0x44ffaa,
      title: 'RODADAS GRÁTIS',
      lines: [
        `Ativado com ${FREE_SPINS_TRIGGER_COUNT}+ Bônus em qualquer posição`,
        `${FREE_SPINS_COUNT} rodadas com multiplicador ${FREE_SPINS_MULTIPLIER}×`,
        'Todos os ganhos são triplicados automaticamente',
        'Pode ser reativado durante as rodadas grátis',
        'O saldo não é deduzido nas rodadas grátis',
      ],
      borderColor: 0x006633,
    });

    return page;
  }

  private addBonusSection(
    page: PIXI.Container,
    y: number,
    opts: {
      icon: string; iconColor: number;
      title: string; titleColor: number;
      lines: string[]; borderColor: number;
    },
  ): number {
    const sectionH = 38 + opts.lines.length * 21 + 10;

    const bg = new PIXI.Graphics();
    bg.beginFill(opts.borderColor, 0.1);
    bg.lineStyle(1, opts.borderColor, 0.65);
    bg.drawRoundedRect(18, y, GAME_WIDTH - 36, sectionH, 10);
    bg.endFill();
    page.addChild(bg);

    // Icon badge
    const iconBg = new PIXI.Graphics();
    iconBg.beginFill(opts.iconColor, 0.85);
    iconBg.drawRoundedRect(28, y + 8, 50, 24, 6);
    iconBg.endFill();
    page.addChild(iconBg);

    const iconTxt = new PIXI.Text(opts.icon, {
      fontFamily: 'Arial',
      fontSize: opts.icon.length > 4 ? 9 : 14,
      fill: WHITE, fontWeight: 'bold',
    });
    iconTxt.x = 28 + 25 - iconTxt.width / 2;
    iconTxt.y = y + 8 + 12 - iconTxt.height / 2;
    page.addChild(iconTxt);

    // Title
    const titleTxt = new PIXI.Text(opts.title, {
      fontFamily: 'Arial', fontSize: 13, fill: opts.titleColor, fontWeight: 'bold',
    });
    titleTxt.x = 86;
    titleTxt.y = y + 10;
    page.addChild(titleTxt);

    // Bullets
    for (let i = 0; i < opts.lines.length; i++) {
      const line = new PIXI.Text(`• ${opts.lines[i]}`, {
        fontFamily: 'Arial', fontSize: 11, fill: 0xcccccc,
      });
      line.x = 30;
      line.y = y + 38 + i * 21;
      page.addChild(line);
    }

    return y + sectionH;
  }

  // ---- Navigation footer ----

  private buildNavFooter(): void {
    const NAV_Y = GAME_HEIGHT - 52;

    const prevBtn = makeNavArrow('◀', () => this.prevPage());
    prevBtn.x = 22;
    prevBtn.y = NAV_Y;
    this.container.addChild(prevBtn);

    const nextBtn = makeNavArrow('▶', () => this.nextPage());
    nextBtn.x = GAME_WIDTH - 80;
    nextBtn.y = NAV_Y;
    this.container.addChild(nextBtn);

    this.pageIndicator = new PIXI.Text('', {
      fontFamily: 'Arial', fontSize: 13, fill: GOLD, fontWeight: 'bold',
    });
    this.container.addChild(this.pageIndicator);
    this.refreshIndicator();
  }

  private refreshIndicator(): void {
    const names = ['PRÊMIOS', 'LINHAS', 'ESPECIAIS'];
    this.pageIndicator.text = `${names[this.pageIndex]}  (${this.pageIndex + 1}/3)`;
    this.pageIndicator.x = GAME_WIDTH / 2 - this.pageIndicator.width / 2;
    this.pageIndicator.y = GAME_HEIGHT - 42;
  }

  private showPage(index: number): void {
    this.pageIndex = index;
    for (let i = 0; i < this.pages.length; i++) {
      this.pages[i].visible = (i === this.pageIndex);
    }
    this.refreshIndicator();
  }

  private prevPage(): void {
    this.showPage((this.pageIndex - 1 + this.pages.length) % this.pages.length);
  }

  private nextPage(): void {
    this.showPage((this.pageIndex + 1) % this.pages.length);
  }

  show(): void {
    this.container.visible = true;
    this.showPage(0);
  }

  hide(): void {
    this.container.visible = false;
  }
}

function makeNavArrow(label: string, onClick: () => void): PIXI.Container {
  const btn = new PIXI.Container();
  const bg = new PIXI.Graphics();
  bg.beginFill(0x220055, 0.9);
  bg.lineStyle(1, 0x6600cc, 0.8);
  bg.drawRoundedRect(0, 0, 56, 34, 8);
  bg.endFill();
  btn.addChild(bg);

  const txt = new PIXI.Text(label, {
    fontFamily: 'Arial', fontSize: 18, fill: GOLD, fontWeight: 'bold',
  });
  txt.x = 28 - txt.width / 2;
  txt.y = 17 - txt.height / 2;
  btn.addChild(txt);

  btn.interactive = true;
  btn.cursor = 'pointer';
  btn.on('pointerdown', onClick);
  btn.on('pointerover', () => { bg.alpha = 1; });
  btn.on('pointerout',  () => { bg.alpha = 0.9; });
  return btn;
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
  btn.on('pointerover', () => { bg.alpha = 1.0; });
  btn.on('pointerout',  () => { bg.alpha = 0.9; });
  return btn;
}
