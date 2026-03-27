import { StatisticalTestHarness } from '../testing/index';
import { CARNIVAL_CONFIG } from '../math/configs/carnival';

/**
 * Statistical RTP validation.
 * Uses 500K spins — fast enough for CI while providing statistical confidence.
 * The full 10M-spin cert run is in `npm run test:stats`.
 *
 * With 500K spins the standard error of the RTP estimator is small enough
 * that observing RTP within ±1% of target is essentially certain for a
 * correctly calibrated game.
 */
describe('StatisticalTestHarness — Carnival 96% RTP', () => {
  const harness = new StatisticalTestHarness(CARNIVAL_CONFIG);

  it(
    'measured RTP is within ±1% of 96% target over 500K spins',
    () => {
      const result = harness.run({
        spinCount: 500_000,
        betAmount: 1.0,
        rtpTolerance: 0.01, // 1% for CI speed
      });

      console.log(
        `[stats] RTP: ${(result.measuredRtp * 100).toFixed(3)}%` +
          ` (target ${(result.targetRtp * 100).toFixed(1)}%)` +
          ` hit-freq ${(result.hitFrequency * 100).toFixed(1)}%` +
          ` max-win ${result.maxWin.toFixed(0)}x`,
      );

      expect(result.withinTolerance).toBe(true);
    },
    60_000, // 60s Jest timeout
  );

  it('hit frequency is in a reasonable range (10%–95%)', () => {
    // Paytable includes 2-match pays on high-frequency symbols (p=0.20),
    // so hit frequency is naturally high (~80%). Upper bound is generous.
    const result = harness.run({ spinCount: 50_000, betAmount: 1.0, rtpTolerance: 0.02 });
    expect(result.hitFrequency).toBeGreaterThan(0.1);
    expect(result.hitFrequency).toBeLessThan(0.95);
  });

  it('StatTestResult fields are populated correctly', () => {
    const result = harness.run({ spinCount: 1_000, betAmount: 2.0, rtpTolerance: 0.1 });
    expect(result.spinCount).toBe(1_000);
    expect(result.totalBet).toBeDefined();
    expect(result.totalBet).toBeCloseTo(2_000, 5);
    expect(result.totalPayout).toBeGreaterThanOrEqual(0);
    expect(result.measuredRtp).toBeGreaterThanOrEqual(0);
    expect(result.maxWin).toBeGreaterThanOrEqual(0);
  });
});
