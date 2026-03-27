import { MathEngine, MathConfig } from '../math/index';
import { CARNIVAL_CONFIG } from '../math/configs/carnival';

// Minimal 3-reel, 3-row, 2-payline config for deterministic assertions
const SIMPLE_CONFIG: MathConfig = {
  name: 'test',
  reels: 3,
  rows: 3,
  targetRtp: 0.96,
  reelStrips: [
    [0, 1, 2, 3, 4],
    [0, 1, 2, 3, 4],
    [0, 1, 2, 3, 4],
  ],
  paylines: [
    { id: 1, rows: [1, 1, 1] }, // middle row
    { id: 2, rows: [0, 0, 0] }, // top row
  ],
  paytable: [
    { symbolId: 0, payouts: [0, 5, 20] },
    { symbolId: 1, payouts: [2, 10, 50] },
    { symbolId: 2, payouts: [0, 3, 15] },
    { symbolId: 3, payouts: [0, 2, 10] },
    { symbolId: 4, payouts: [0, 1, 5] },
  ],
};

describe('MathEngine — resolveGrid', () => {
  const engine = new MathEngine(SIMPLE_CONFIG);

  it('returns grid[reels][rows] with correct dimensions', () => {
    const grid = engine.resolveGrid([0, 0, 0]);
    expect(grid).toHaveLength(3);
    expect(grid[0]).toHaveLength(3);
  });

  it('resolves symbols for stop=0 (top 3 of strip)', () => {
    const grid = engine.resolveGrid([0, 0, 0]);
    // Strip [0,1,2,3,4], stop=0 → visible rows: [0,1,2]
    expect(grid[0]).toEqual([0, 1, 2]);
    expect(grid[1]).toEqual([0, 1, 2]);
    expect(grid[2]).toEqual([0, 1, 2]);
  });

  it('wraps around strip end correctly', () => {
    const grid = engine.resolveGrid([4, 4, 4]);
    // stop=4 → indices 4,0,1 → symbols [4,0,1]
    expect(grid[0]).toEqual([4, 0, 1]);
  });

  it('each reel uses its own stop', () => {
    const grid = engine.resolveGrid([0, 1, 2]);
    expect(grid[0][0]).toBe(0); // reel0 stop=0 → top symbol=0
    expect(grid[1][0]).toBe(1); // reel1 stop=1 → top symbol=1
    expect(grid[2][0]).toBe(2); // reel2 stop=2 → top symbol=2
  });
});

describe('MathEngine — evaluateGrid', () => {
  const engine = new MathEngine(SIMPLE_CONFIG);

  it('returns no wins when no payline matches', () => {
    // stops [0,1,2] → middle row: sym1, sym2, sym3 — no consecutive match
    const grid = engine.resolveGrid([0, 1, 2]);
    const wins = engine.evaluateGrid(grid, 20);
    expect(wins).toHaveLength(0);
  });

  it('detects 3-of-a-kind on center payline', () => {
    // stops [0,0,0] → middle row: 1,1,1 → 3-of-sym-1
    const grid = engine.resolveGrid([0, 0, 0]);
    const wins = engine.evaluateGrid(grid, 20);
    const centerWin = wins.find((w) => w.paylineId === 1);
    expect(centerWin).toBeDefined();
    expect(centerWin!.symbolId).toBe(1);
    expect(centerWin!.count).toBe(3);
    // lineBet = 20/2 = 10; multiplier for sym1 3-match = 10; payout = 100
    expect(centerWin!.payout).toBe(100);
  });

  it('detects 2-of-a-kind when paytable supports it', () => {
    // stops [0,0,1] → middle row: sym1, sym1, sym2
    // sym1 has payouts[0]=2 (2-match pay)
    const grid = engine.resolveGrid([0, 0, 1]);
    const wins = engine.evaluateGrid(grid, 20);
    const twoMatch = wins.find((w) => w.count === 2 && w.symbolId === 1);
    expect(twoMatch).toBeDefined();
    expect(twoMatch!.payout).toBe(20); // lineBet=10, 2x=10*2
  });

  it('does not pay for 2-of-a-kind when multiplier is 0', () => {
    // sym0 has payouts[0]=0 (no 2-match)
    // stops that give sym0,sym0,different on middle row:
    // strip=[0,1,2,3,4]: middle row (index 1) at stop s = strip[s+1]
    // stop=4 → middle row sym = strip[0] = 0
    // stops=[4,4,0]: middle row = sym0, sym0, sym1 — but sym0 has no 2-match
    const grid = engine.resolveGrid([4, 4, 0]);
    // reel0 middle = strip[(4+1)%5] = strip[0] = 0
    // reel1 middle = 0
    // reel2 middle = strip[(0+1)%5] = strip[1] = 1
    const wins = engine.evaluateGrid(grid, 20);
    const twoMatchSym0 = wins.find((w) => w.count === 2 && w.symbolId === 0);
    expect(twoMatchSym0).toBeUndefined();
  });

  it('scores multiple paylines independently', () => {
    // stops [0,0,0] → top row: 0,0,0 (sym0, 3-match) AND middle row: 1,1,1 (sym1, 3-match)
    const grid = engine.resolveGrid([0, 0, 0]);
    const wins = engine.evaluateGrid(grid, 20);
    expect(wins.length).toBeGreaterThanOrEqual(2);
    const topWin = wins.find((w) => w.paylineId === 2);
    expect(topWin).toBeDefined();
    expect(topWin!.symbolId).toBe(0);
    expect(topWin!.count).toBe(3);
  });
});

describe('CARNIVAL_CONFIG shape', () => {
  it('has 5 reels, 3 rows, 20 paylines', () => {
    expect(CARNIVAL_CONFIG.reels).toBe(5);
    expect(CARNIVAL_CONFIG.rows).toBe(3);
    expect(CARNIVAL_CONFIG.paylines).toHaveLength(20);
    expect(CARNIVAL_CONFIG.reelStrips).toHaveLength(5);
  });

  it('all reel strips have length 20', () => {
    for (const strip of CARNIVAL_CONFIG.reelStrips) {
      expect(strip).toHaveLength(20);
    }
  });

  it('all paylines have correct number of rows entries', () => {
    for (const pl of CARNIVAL_CONFIG.paylines) {
      expect(pl.rows).toHaveLength(CARNIVAL_CONFIG.reels);
      for (const row of pl.rows) {
        expect(row).toBeGreaterThanOrEqual(0);
        expect(row).toBeLessThan(CARNIVAL_CONFIG.rows);
      }
    }
  });

  it('paytable covers all 8 symbols', () => {
    const ids = CARNIVAL_CONFIG.paytable.map((e) => e.symbolId).sort((a, b) => a - b);
    expect(ids).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
});
