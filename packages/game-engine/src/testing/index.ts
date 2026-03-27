import { SeededRNG } from '../rng/index';
import { SlotEngine } from '../engine/index';
import { MathConfig } from '../math/index';

export interface StatTestConfig {
  spinCount: number;
  /** Acceptable absolute deviation from targetRtp, e.g. 0.005 = ±0.5% */
  rtpTolerance: number;
  /** Per-spin total wager */
  betAmount: number;
  /**
   * Optional PRNG seed. Defaults to a fixed value so runs are reproducible.
   * Uses SeededRNG (xorshift32) — fast but NOT cryptographically secure.
   */
  seed?: number;
}

export interface StatTestResult {
  spinCount: number;
  totalBet: number;
  totalPayout: number;
  measuredRtp: number;
  targetRtp: number;
  /** True when |measuredRtp - targetRtp| <= rtpTolerance */
  withinTolerance: boolean;
  /** Fraction of spins that returned any win */
  hitFrequency: number;
  /** Largest single-spin payout observed */
  maxWin: number;
}

/**
 * Monte-Carlo RTP / volatility validation harness.
 *
 * Runs N spins against the live SlotEngine and measures:
 *   - Empirical RTP
 *   - Hit frequency
 *   - Max win
 *
 * Regulatory requirement (Lei 14.790/2023 / GLI standard):
 *   10M spins, RTP within ±0.5% of certified target.
 */
export class StatisticalTestHarness {
  constructor(private readonly mathConfig: MathConfig) {}

  run(config: StatTestConfig): StatTestResult {
    const { spinCount, rtpTolerance, betAmount, seed = 0xc0decafe } = config;

    // Use SeededRNG for speed and reproducibility (not CryptoRNG)
    const rng = new SeededRNG(seed);
    const engine = new SlotEngine(this.mathConfig, rng);

    let totalPayout = 0;
    let winCount = 0;
    let maxWin = 0;

    for (let i = 0; i < spinCount; i++) {
      const result = engine.spin({ betAmount });
      totalPayout += result.totalPayout;
      if (result.totalPayout > 0) winCount++;
      if (result.totalPayout > maxWin) maxWin = result.totalPayout;
    }

    const totalBet = spinCount * betAmount;
    const measuredRtp = totalPayout / totalBet;
    const targetRtp = this.mathConfig.targetRtp;
    const withinTolerance = Math.abs(measuredRtp - targetRtp) <= rtpTolerance;
    const hitFrequency = winCount / spinCount;

    return {
      spinCount,
      totalBet,
      totalPayout,
      measuredRtp,
      targetRtp,
      withinTolerance,
      hitFrequency,
      maxWin,
    };
  }
}
