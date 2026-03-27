/**
 * Standalone 10M-spin RTP validation script.
 * Usage: npm run test:stats  (requires `npm run build` first)
 */
import { StatisticalTestHarness } from './index';
import { CARNIVAL_CONFIG } from '../math/configs/carnival';

const SPIN_COUNT = 10_000_000;
const BET_AMOUNT = 1.0;
const RTP_TOLERANCE = 0.005; // ±0.5%

function formatPct(n: number): string {
  return `${(n * 100).toFixed(4)}%`;
}

console.log('=== Slot Game RTP Statistical Validation ===');
console.log(`Game   : ${CARNIVAL_CONFIG.name}`);
console.log(`Target : ${formatPct(CARNIVAL_CONFIG.targetRtp)}`);
console.log(`Spins  : ${SPIN_COUNT.toLocaleString()}`);
console.log(`Bet    : ${BET_AMOUNT}`);
console.log('');
console.log('Running simulation…');

const start = Date.now();
const harness = new StatisticalTestHarness(CARNIVAL_CONFIG);
const result = harness.run({
  spinCount: SPIN_COUNT,
  betAmount: BET_AMOUNT,
  rtpTolerance: RTP_TOLERANCE,
});
const elapsed = ((Date.now() - start) / 1000).toFixed(1);

console.log('');
console.log(`Measured RTP    : ${formatPct(result.measuredRtp)}`);
console.log(`Target   RTP    : ${formatPct(result.targetRtp)}`);
console.log(`Delta           : ${formatPct(Math.abs(result.measuredRtp - result.targetRtp))}`);
console.log(`Tolerance       : ±${formatPct(RTP_TOLERANCE)}`);
console.log(`Within tolerance: ${result.withinTolerance ? 'YES ✓' : 'NO ✗'}`);
console.log('');
console.log(`Hit frequency   : ${formatPct(result.hitFrequency)}`);
console.log(`Max win         : ${result.maxWin.toFixed(2)}x bet`);
console.log(`Total paid out  : ${result.totalPayout.toFixed(2)}`);
console.log(`Elapsed         : ${elapsed}s`);
console.log('');

if (!result.withinTolerance) {
  console.error('FAIL: RTP is outside tolerance. Paytable calibration required.');
  process.exit(1);
}

console.log('PASS: RTP validation successful.');
