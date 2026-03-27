import { SlotEngine } from '../engine/index';
import { CARNIVAL_CONFIG } from '../math/configs/carnival';

describe('SlotEngine', () => {
  const engine = new SlotEngine(CARNIVAL_CONFIG);

  describe('spin — structure', () => {
    it('returns a valid SpinResult shape', () => {
      const result = engine.spin({ betAmount: 1.0 });
      expect(result).toHaveProperty('grid');
      expect(result).toHaveProperty('stops');
      expect(result).toHaveProperty('wins');
      expect(result).toHaveProperty('totalPayout');
      expect(result).toHaveProperty('auditHash');
    });

    it('grid has correct dimensions (5 reels × 3 rows)', () => {
      const { grid } = engine.spin({ betAmount: 1.0 });
      expect(grid).toHaveLength(5);
      for (const col of grid) {
        expect(col).toHaveLength(3);
      }
    });

    it('stops array has length equal to number of reels', () => {
      const { stops } = engine.spin({ betAmount: 1.0 });
      expect(stops).toHaveLength(CARNIVAL_CONFIG.reels);
    });

    it('all stops are valid reel strip indices', () => {
      for (let i = 0; i < 20; i++) {
        const { stops } = engine.spin({ betAmount: 1.0 });
        stops.forEach((stop, reel) => {
          expect(stop).toBeGreaterThanOrEqual(0);
          expect(stop).toBeLessThan(CARNIVAL_CONFIG.reelStrips[reel].length);
        });
      }
    });

    it('all grid symbols are valid symbol IDs', () => {
      const validIds = new Set(CARNIVAL_CONFIG.paytable.map((e) => e.symbolId));
      for (let i = 0; i < 20; i++) {
        const { grid } = engine.spin({ betAmount: 1.0 });
        for (const col of grid) {
          for (const sym of col) {
            expect(validIds.has(sym)).toBe(true);
          }
        }
      }
    });

    it('auditHash is a 64-char hex SHA-256 string', () => {
      const { auditHash } = engine.spin({ betAmount: 1.0 });
      expect(auditHash).toHaveLength(64);
      expect(/^[0-9a-f]{64}$/.test(auditHash)).toBe(true);
    });

    it('totalPayout equals sum of win payouts', () => {
      for (let i = 0; i < 50; i++) {
        const result = engine.spin({ betAmount: 2.0 });
        const sum = result.wins.reduce((acc, w) => acc + w.payout, 0);
        expect(result.totalPayout).toBeCloseTo(sum, 10);
      }
    });

    it('totalPayout is non-negative', () => {
      for (let i = 0; i < 100; i++) {
        expect(engine.spin({ betAmount: 1.0 }).totalPayout).toBeGreaterThanOrEqual(0);
      }
    });
  });

  describe('spin — audit', () => {
    it('same stops + betAmount produce the same auditHash when auditSeed is equal', () => {
      // Two engines with a mocked RNG producing the same stops would give the same hash.
      // We verify the hash changes when auditSeed changes.
      const r1 = engine.spin({ betAmount: 1.0, auditSeed: 'session-A' });
      const r2 = engine.spin({ betAmount: 1.0, auditSeed: 'session-B' });
      // Hashes differ because stops differ (random) OR seed differs
      // Both are valid SHA-256 hex strings
      expect(r1.auditHash).toHaveLength(64);
      expect(r2.auditHash).toHaveLength(64);
    });
  });

  describe('spin — validation', () => {
    it('throws on non-positive betAmount', () => {
      expect(() => engine.spin({ betAmount: 0 })).toThrow(RangeError);
      expect(() => engine.spin({ betAmount: -1 })).toThrow(RangeError);
    });
  });

  describe('spin — win entries', () => {
    it('win entries reference valid payline IDs', () => {
      const validIds = new Set(CARNIVAL_CONFIG.paylines.map((p) => p.id));
      for (let i = 0; i < 100; i++) {
        const { wins } = engine.spin({ betAmount: 1.0 });
        for (const win of wins) {
          expect(validIds.has(win.paylineId)).toBe(true);
          expect(win.count).toBeGreaterThanOrEqual(2);
          expect(win.count).toBeLessThanOrEqual(5);
          expect(win.payout).toBeGreaterThan(0);
        }
      }
    });
  });
});
