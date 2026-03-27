// InfoScreen — game rules, how to play, feature explanations
import * as PIXI from 'pixi.js';
import {
  GAME_WIDTH, GAME_HEIGHT, BET_OPTIONS,
  FREE_SPINS_COUNT, FREE_SPINS_MULTIPLIER, FREE_SPINS_TRIGGER_COUNT,
  PAYLINE_COUNT, REEL_COUNT, VISIBLE_ROWS,
} from '../config';

export class InfoScreen {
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
    const bd = new PIXI.Graphics();
    bd.beginFill(0x000000, 0.93);
    bd.drawRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    bd.endFill();
    bd.interactive = true;
    this.container.addChild(bd);

    // Panel
    const panel = new PIXI.Graphics();
    panel.beginFill(0x060018, 1);
    panel.lineStyle(2, 0x0088cc, 1);
    panel.drawRoundedRect(12, 8, GAME_WIDTH - 24, GAME_HEIGHT - 16, 14);
    panel.endFill();
    this.container.addChild(panel);

    // Cyan accent strip
    const accent = new PIXI.Graphics();
    accent.beginFill(0x00ccff, 0.7);
    accent.drawRect(12, 8, GAME_WIDTH - 24, 3);
    accent.endFill();
    this.container.addChild(accent);

    // Title
    const title = new PIXI.Text('COMO JOGAR', {
      fontFamily: 'Arial', fontSize: 18,
      fill: 0x00eeff, fontWeight: 'bold', letterSpacing: 3,
    });
    title.x = GAME_WIDTH / 2 - title.width / 2;
    title.y = 19;
    this.container.addChild(title);

    // Close button
    const closeBtn = makeCloseBtn(() => this.hide());
    closeBtn.x = GAME_WIDTH - 58;
    closeBtn.y = 14;
    this.container.addChild(closeBtn);

    // Rule
    const hr = new PIXI.Graphics();
    hr.lineStyle(1, 0x0088cc, 0.6);
    hr.moveTo(20, 54);
    hr.lineTo(GAME_WIDTH - 20, 54);
    this.container.addChild(hr);

    this.pages.push(this.buildHowToPlayPage());
    this.pages.push(this.buildGameRulesPage());
    this.pages.push(this.buildFeaturesPage());
    for (const p of this.pages) this.container.addChild(p);

    this.buildNavFooter();
    this.showPage(0);
  }

  private buildHowToPlayPage(): PIXI.Container {
    const page = new PIXI.Container();

    const sub = new PIXI.Text('PASSO A PASSO', {
      fontFamily: 'Arial', fontSize: 11, fill: 0x888888, letterSpacing: 1,
    });
    sub.x = GAME_WIDTH / 2 - sub.width / 2;
    sub.y = 64;
    page.addChild(sub);

    const steps = [
      {
        num: '1', color: 0xffd700,
        title: 'ESCOLHA SUA APOSTA',
        lines: [
          'Use [−] e [+] para ajustar o valor da aposta',
          `Apostas de R$ ${BET_OPTIONS[0].toFixed(2)} a R$ ${BET_OPTIONS[BET_OPTIONS.length - 1].toFixed(2)}`,
          'Pressione MAX para apostar o valor máximo',
        ],
      },
      {
        num: '2', color: 0x44ffaa,
        title: 'PRESSIONE GIRAR',
        lines: [
          'Clique no botão GIRAR para girar os carretéis',
          'Use a barra de espaço como atalho',
          'Ative AUTO para girar automaticamente',
        ],
      },
      {
        num: '3', color: 0xff8844,
        title: 'VEJA SEUS GANHOS',
        lines: [
          '3, 4 ou 5 símbolos iguais em uma linha ganham',
          'As combinações são contadas da esquerda para a direita',
          'Múltiplas linhas podem ganhar ao mesmo tempo',
        ],
      },
      {
        num: '4', color: 0xaa44ff,
        title: 'BÔNUS ESPECIAIS',
        lines: [
          `${FREE_SPINS_TRIGGER_COUNT}+ Bônus (Scatter) = ${FREE_SPINS_COUNT} Rodadas Grátis × ${FREE_SPINS_MULTIPLIER}`,
          'WILD substitui símbolos regulares nas linhas',
          'Rodadas Grátis não deduzem do saldo',
        ],
      },
    ];

    let y = 84;
    for (const step of steps) {
      y = addStep(page, y, step.num, step.color, step.title, step.lines);
      y += 8;
    }

    return page;
  }

  private buildGameRulesPage(): PIXI.Container {
    const page = new PIXI.Container();

    const sub = new PIXI.Text('REGRAS DO JOGO', {
      fontFamily: 'Arial', fontSize: 11, fill: 0x888888, letterSpacing: 1,
    });
    sub.x = GAME_WIDTH / 2 - sub.width / 2;
    sub.y = 64;
    page.addChild(sub);

    const sections: Array<{ title: string; color: number; lines: string[] }> = [
      {
        title: 'ESTRUTURA DO JOGO',
        color: 0x0088cc,
        lines: [
          `${REEL_COUNT} carretéis × ${VISIBLE_ROWS} linhas visíveis`,
          `${PAYLINE_COUNT} linhas de pagamento ativas`,
          'Combinações válidas da esquerda para a direita',
          'Apenas a combinação de maior valor paga por linha',
          'Múltiplas linhas podem pagar simultaneamente',
        ],
      },
      {
        title: 'VALORES & PAGAMENTOS',
        color: 0xffd700,
        lines: [
          'Cada ganho é multiplicado pela aposta por linha',
          'Aposta por linha = Aposta total ÷ 20 linhas',
          'Scatter paga sobre a APOSTA TOTAL',
          'Ganhos de rodadas grátis multiplicados por 3×',
          'Ganhos acumulam em rodadas consecutivas',
        ],
      },
      {
        title: 'REGRAS GERAIS',
        color: 0x44ffaa,
        lines: [
          'O RNG (Gerador de Números Aleatórios) é certificado',
          'RTP (retorno ao jogador) configurado para ~96%',
          'Malfuncionamento anula apostas e pagamentos',
          'Máximo responsabilidade para apostas aprovadas',
        ],
      },
    ];

    let y = 82;
    for (const sec of sections) {
      y = addInfoSection(page, y, sec.title, sec.color, sec.lines);
      y += 10;
    }

    return page;
  }

  private buildFeaturesPage(): PIXI.Container {
    const page = new PIXI.Container();

    const sub = new PIXI.Text('FUNCIONALIDADES', {
      fontFamily: 'Arial', fontSize: 11, fill: 0x888888, letterSpacing: 1,
    });
    sub.x = GAME_WIDTH / 2 - sub.width / 2;
    sub.y = 64;
    page.addChild(sub);

    const features: Array<{ icon: string; color: number; title: string; lines: string[] }> = [
      {
        icon: '⚡', color: 0xffcc00,
        title: 'MODO TURBO',
        lines: [
          'Acelera as animações dos carretéis',
          'Apresentação de ganhos mais rápida',
          'Ideal para jogadores experientes',
          'Ative pelo botão ⚡ no painel de controle',
        ],
      },
      {
        icon: '🔄', color: 0x44ff88,
        title: 'GIRO AUTOMÁTICO (AUTO)',
        lines: [
          'Selecione 5, 10, 25 ou 50 giros automáticos',
          'O jogo gira automaticamente o número escolhido',
          'Para a qualquer momento pressionando AUTO',
          'Para automaticamente ao ativar Rodadas Grátis',
        ],
      },
      {
        icon: '🔊', color: 0x00ccff,
        title: 'CONTROLE DE SOM',
        lines: [
          'Ative/desative todos os sons do jogo',
          'Efeitos de carretéis, vitórias e bônus',
          'Configuração salva para a próxima sessão',
        ],
      },
      {
        icon: '📜', color: 0xcc88ff,
        title: 'HISTÓRICO',
        lines: [
          'Visualize os últimos 10 resultados',
          'Mostra aposta e ganhos de cada rodada',
          'Acesse pelo painel de Configurações (⚙️)',
        ],
      },
    ];

    let y = 82;
    for (const f of features) {
      y = addFeatureBlock(page, y, f.icon, f.color, f.title, f.lines);
      y += 8;
    }

    return page;
  }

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
      fontFamily: 'Arial', fontSize: 13, fill: 0x00eeff, fontWeight: 'bold',
    });
    this.container.addChild(this.pageIndicator);
    this.refreshIndicator();
  }

  private refreshIndicator(): void {
    const names = ['COMO JOGAR', 'REGRAS', 'RECURSOS'];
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

// ---- Helpers ----

function addStep(
  page: PIXI.Container,
  y: number,
  num: string,
  color: number,
  title: string,
  lines: string[],
): number {
  const h = 38 + lines.length * 21 + 8;

  const bg = new PIXI.Graphics();
  bg.beginFill(color, 0.07);
  bg.lineStyle(1, color, 0.5);
  bg.drawRoundedRect(18, y, GAME_WIDTH - 36, h, 10);
  bg.endFill();
  page.addChild(bg);

  // Step number badge
  const badge = new PIXI.Graphics();
  badge.beginFill(color, 0.9);
  badge.drawCircle(0, 0, 14);
  badge.endFill();
  badge.x = 40;
  badge.y = y + 15;
  page.addChild(badge);

  const numTxt = new PIXI.Text(num, {
    fontFamily: 'Arial', fontSize: 14, fill: 0x000000, fontWeight: 'bold',
  });
  numTxt.x = 40 - numTxt.width / 2;
  numTxt.y = 15 - numTxt.height / 2 + y;
  page.addChild(numTxt);

  const titleTxt = new PIXI.Text(title, {
    fontFamily: 'Arial', fontSize: 13, fill: color, fontWeight: 'bold',
  });
  titleTxt.x = 64;
  titleTxt.y = y + 8;
  page.addChild(titleTxt);

  for (let i = 0; i < lines.length; i++) {
    const lineTxt = new PIXI.Text(`• ${lines[i]}`, {
      fontFamily: 'Arial', fontSize: 11, fill: 0xcccccc,
    });
    lineTxt.x = 30;
    lineTxt.y = y + 32 + i * 21;
    page.addChild(lineTxt);
  }

  return y + h;
}

function addInfoSection(
  page: PIXI.Container,
  y: number,
  title: string,
  color: number,
  lines: string[],
): number {
  const h = 32 + lines.length * 21 + 8;

  const bg = new PIXI.Graphics();
  bg.beginFill(color, 0.07);
  bg.lineStyle(1, color, 0.5);
  bg.drawRoundedRect(18, y, GAME_WIDTH - 36, h, 10);
  bg.endFill();
  page.addChild(bg);

  // Side accent bar
  const bar = new PIXI.Graphics();
  bar.beginFill(color, 0.8);
  bar.drawRoundedRect(18, y, 4, h, 3);
  bar.endFill();
  page.addChild(bar);

  const titleTxt = new PIXI.Text(title, {
    fontFamily: 'Arial', fontSize: 13, fill: color, fontWeight: 'bold',
  });
  titleTxt.x = 30;
  titleTxt.y = y + 8;
  page.addChild(titleTxt);

  for (let i = 0; i < lines.length; i++) {
    const lineTxt = new PIXI.Text(`• ${lines[i]}`, {
      fontFamily: 'Arial', fontSize: 11, fill: 0xcccccc,
    });
    lineTxt.x = 30;
    lineTxt.y = y + 30 + i * 21;
    page.addChild(lineTxt);
  }

  return y + h;
}

function addFeatureBlock(
  page: PIXI.Container,
  y: number,
  icon: string,
  color: number,
  title: string,
  lines: string[],
): number {
  const h = 36 + lines.length * 20 + 8;

  const bg = new PIXI.Graphics();
  bg.beginFill(color, 0.07);
  bg.lineStyle(1, color, 0.5);
  bg.drawRoundedRect(18, y, GAME_WIDTH - 36, h, 10);
  bg.endFill();
  page.addChild(bg);

  const iconTxt = new PIXI.Text(icon, {
    fontFamily: 'Arial', fontSize: 22, fill: color,
  });
  iconTxt.x = 30;
  iconTxt.y = y + 7;
  page.addChild(iconTxt);

  const titleTxt = new PIXI.Text(title, {
    fontFamily: 'Arial', fontSize: 13, fill: color, fontWeight: 'bold',
  });
  titleTxt.x = 62;
  titleTxt.y = y + 10;
  page.addChild(titleTxt);

  for (let i = 0; i < lines.length; i++) {
    const lineTxt = new PIXI.Text(`• ${lines[i]}`, {
      fontFamily: 'Arial', fontSize: 11, fill: 0xcccccc,
    });
    lineTxt.x = 30;
    lineTxt.y = y + 34 + i * 20;
    page.addChild(lineTxt);
  }

  return y + h;
}

function makeNavArrow(label: string, onClick: () => void): PIXI.Container {
  const btn = new PIXI.Container();
  const bg = new PIXI.Graphics();
  bg.beginFill(0x001a33, 0.9);
  bg.lineStyle(1, 0x0088cc, 0.8);
  bg.drawRoundedRect(0, 0, 56, 34, 8);
  bg.endFill();
  btn.addChild(bg);

  const txt = new PIXI.Text(label, {
    fontFamily: 'Arial', fontSize: 18, fill: 0x00eeff, fontWeight: 'bold',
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
  return btn;
}
