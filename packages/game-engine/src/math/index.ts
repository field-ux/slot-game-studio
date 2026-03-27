/** Symbol identifier (0 = lowest value, higher = more valuable) */
export type SymbolId = number;

export interface PaylineDefinition {
  id: number;
  /**
   * Row index for each reel column (0 = top, 1 = middle, 2 = bottom).
   * Length must equal MathConfig.reels.
   */
  rows: number[];
}

export interface PaytableEntry {
  symbolId: SymbolId;
  /**
   * Payout multipliers indexed by (matchCount - 2).
   *   payouts[0] = 2-of-a-kind multiplier (0 = no pay)
   *   payouts[1] = 3-of-a-kind multiplier
   *   payouts[2] = 4-of-a-kind multiplier
   *   payouts[3] = 5-of-a-kind multiplier
   * Applied to the per-line bet (betAmount / paylines.length).
   */
  payouts: number[];
}

export interface MathConfig {
  name: string;
  /** Number of reels */
  reels: number;
  /** Number of rows visible on screen */
  rows: number;
  /** Symbol strips per reel (one array per reel, weighted by repetition) */
  reelStrips: SymbolId[][];
  paylines: PaylineDefinition[];
  paytable: PaytableEntry[];
  /** Target Return to Player, e.g. 0.96 for 96% */
  targetRtp: number;
  /**
   * Symbol ID that acts as wild — substitutes for any non-scatter symbol on paylines.
   * The wild's own paytable entry is used when an entire payline consists only of wilds.
   */
  wildSymbolId?: SymbolId;
  /**
   * Symbol ID that acts as scatter — pays anywhere on the grid, independent of paylines.
   * Scatters are excluded from payline evaluation.
   */
  scatterSymbolId?: SymbolId;
  /**
   * Scatter payout multipliers applied to the total bet.
   * Index 0 = minScatterCount matches, index 1 = minScatterCount+1, etc.
   */
  scatterPayouts?: number[];
  /** Minimum number of scatters required for a payout (default: 3) */
  minScatterCount?: number;
}

export interface WinEntry {
  paylineId: number;
  symbolId: SymbolId;
  /** Number of consecutive matching symbols from reel 0 */
  count: number;
  /** Win amount in same units as betAmount */
  payout: number;
}

export interface ScatterWin {
  symbolId: SymbolId;
  count: number;
  /** Win amount in same units as betAmount */
  payout: number;
}

export class MathEngine {
  constructor(public readonly config: MathConfig) {}

  /**
   * Resolve the visible symbol grid from reel stop positions.
   * Returns grid[reel][row] — reel is the column index (0..reels-1),
   * row is the row index (0 = top, rows-1 = bottom).
   */
  resolveGrid(stops: number[]): number[][] {
    const { reels, rows, reelStrips } = this.config;
    const grid: number[][] = [];
    for (let reel = 0; reel < reels; reel++) {
      const strip = reelStrips[reel];
      const stop = stops[reel];
      const col: number[] = [];
      for (let row = 0; row < rows; row++) {
        col.push(strip[(stop + row) % strip.length]);
      }
      grid.push(col);
    }
    return grid;
  }

  /**
   * Evaluate all paylines on a resolved grid and return wins.
   * betAmount is the total wager; payout is scaled to per-line bet.
   * Wilds substitute for any non-scatter symbol.
   */
  evaluateGrid(grid: number[][], betAmount: number): WinEntry[] {
    const wins: WinEntry[] = [];
    for (const payline of this.config.paylines) {
      const win = this.evaluatePayline(grid, payline, betAmount);
      if (win !== null) wins.push(win);
    }
    return wins;
  }

  /**
   * Count scatter symbols anywhere on the grid and return a payout if
   * the count meets minScatterCount. Returns null if no scatter config.
   */
  evaluateScatter(grid: number[][], betAmount: number): ScatterWin | null {
    const { scatterSymbolId, scatterPayouts, minScatterCount = 3 } = this.config;
    if (scatterSymbolId === undefined || !scatterPayouts || scatterPayouts.length === 0) {
      return null;
    }

    let count = 0;
    for (let reel = 0; reel < this.config.reels; reel++) {
      for (let row = 0; row < this.config.rows; row++) {
        if (grid[reel][row] === scatterSymbolId) count++;
      }
    }

    if (count < minScatterCount) return null;
    const multiplier = scatterPayouts[count - minScatterCount] ?? 0;
    if (multiplier === 0) return null;

    return { symbolId: scatterSymbolId, count, payout: betAmount * multiplier };
  }

  private evaluatePayline(
    grid: number[][],
    payline: PaylineDefinition,
    betAmount: number,
  ): WinEntry | null {
    const { reels, paytable, paylines, wildSymbolId, scatterSymbolId } = this.config;
    const lineBet = betAmount / paylines.length;

    // Determine the leading (base) symbol — the first non-wild, non-scatter symbol.
    // If reel 0 is wild, scan forward to find the first concrete symbol.
    let firstSymbol = grid[0][payline.rows[0]];
    if (wildSymbolId !== undefined && firstSymbol === wildSymbolId) {
      firstSymbol = -1; // sentinel: "not yet determined"
      for (let reel = 0; reel < reels; reel++) {
        const sym = grid[reel][payline.rows[reel]];
        if (sym !== wildSymbolId && (scatterSymbolId === undefined || sym !== scatterSymbolId)) {
          firstSymbol = sym;
          break;
        }
      }
      if (firstSymbol === -1) {
        // Entire payline is wilds — pay using the wild symbol's own entry
        firstSymbol = wildSymbolId;
      }
    }

    // Scatters do not contribute to payline wins
    if (scatterSymbolId !== undefined && firstSymbol === scatterSymbolId) return null;

    // Count consecutive matching symbols from left (wilds count as a match)
    let count = 0;
    for (let reel = 0; reel < reels; reel++) {
      const sym = grid[reel][payline.rows[reel]];
      const isMatch =
        sym === firstSymbol ||
        (wildSymbolId !== undefined && sym === wildSymbolId);
      if (isMatch) {
        count++;
      } else {
        break;
      }
    }

    if (count < 2) return null;

    const entry = paytable.find((e) => e.symbolId === firstSymbol);
    if (!entry) return null;

    const multiplier = entry.payouts[count - 2] ?? 0;
    if (multiplier === 0) return null;

    return { paylineId: payline.id, symbolId: firstSymbol, count, payout: lineBet * multiplier };
  }

  /**
   * Enumerate all stop combinations and compute theoretical RTP.
   * Expensive for large strips — use StatisticalTestHarness for quick estimates.
   * Complexity: O(product of strip lengths × paylines × reels).
   */
  theoreticalRtp(): number {
    const strips = this.config.reelStrips;
    const totalCombinations = strips.reduce((acc, s) => acc * s.length, 1);
    let totalPayout = 0;

    const stops = new Array<number>(this.config.reels).fill(0);

    for (let combo = 0; combo < totalCombinations; combo++) {
      const grid = this.resolveGrid(stops);
      const wins = this.evaluateGrid(grid, 1);
      totalPayout += wins.reduce((acc, w) => acc + w.payout, 0);
      const scatterWin = this.evaluateScatter(grid, 1);
      if (scatterWin) totalPayout += scatterWin.payout;

      // Increment stop counters (least-significant = last reel)
      for (let r = this.config.reels - 1; r >= 0; r--) {
        stops[r]++;
        if (stops[r] < strips[r].length) break;
        stops[r] = 0;
      }
    }

    return totalPayout / totalCombinations;
  }
}
