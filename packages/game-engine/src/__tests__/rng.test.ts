import { CryptoRNG, auditHash } from '../rng/index';

describe('CryptoRNG', () => {
  const rng = new CryptoRNG();

  describe('nextInt', () => {
    it('returns integers within [0, max)', () => {
      for (let max = 1; max <= 200; max += 7) {
        for (let i = 0; i < 50; i++) {
          const v = rng.nextInt(max);
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThan(max);
          expect(Number.isInteger(v)).toBe(true);
        }
      }
    });

    it('handles max = 1 (always returns 0)', () => {
      for (let i = 0; i < 20; i++) {
        expect(rng.nextInt(1)).toBe(0);
      }
    });

    it('throws on non-positive max', () => {
      expect(() => rng.nextInt(0)).toThrow(RangeError);
      expect(() => rng.nextInt(-5)).toThrow(RangeError);
    });

    it('throws on non-integer max', () => {
      expect(() => rng.nextInt(1.5)).toThrow(RangeError);
    });

    it('produces all values in range for small max (chi-squared)', () => {
      const max = 6;
      const samples = 60_000;
      const counts = new Array<number>(max).fill(0);
      for (let i = 0; i < samples; i++) counts[rng.nextInt(max)]++;

      const expected = samples / max;
      // Each count should be within ±10% of expected (extremely likely with 60K samples)
      for (const count of counts) {
        expect(count).toBeGreaterThan(expected * 0.9);
        expect(count).toBeLessThan(expected * 1.1);
      }
    });

    it('works across buffer boundaries (bufferSize = 16)', () => {
      const smallBuf = new CryptoRNG(16); // only 4 uint32s per buffer
      const vals: number[] = [];
      for (let i = 0; i < 100; i++) vals.push(smallBuf.nextInt(20));
      expect(vals.every((v) => v >= 0 && v < 20)).toBe(true);
    });
  });

  describe('nextFloat', () => {
    it('returns floats in [0, 1)', () => {
      for (let i = 0; i < 1000; i++) {
        const f = rng.nextFloat();
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThan(1);
      }
    });
  });

  describe('auditHash', () => {
    it('returns a 64-char hex string (SHA-256)', () => {
      const h = auditHash('test-payload');
      expect(h).toHaveLength(64);
      expect(/^[0-9a-f]{64}$/.test(h)).toBe(true);
    });

    it('is deterministic', () => {
      expect(auditHash('abc')).toBe(auditHash('abc'));
    });

    it('changes with input', () => {
      expect(auditHash('a')).not.toBe(auditHash('b'));
    });
  });
});
