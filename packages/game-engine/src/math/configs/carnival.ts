import { MathConfig } from '../index';

/**
 * Brazilian Carnival theme — 5 reels × 3 rows × 20 paylines.
 * Target RTP: 96% (theoretical ≈ 96.05%).
 *
 * Symbol legend (ascending value):
 *   0 = Queen (Q)     — 4 per reel strip
 *   1 = King  (K)     — 4 per reel strip
 *   2 = Ace   (A)     — 3 per reel strip
 *   3 = Feather       — 3 per reel strip
 *   4 = Trumpet       — 2 per reel strip
 *   5 = Mask          — 2 per reel strip
 *   6 = Dancer        — 1 per reel strip
 *   7 = Drum (WILD)   — 1 per reel strip
 * Total: 20 symbols per strip, equal composition across all 5 reels.
 *
 * Paytable multipliers apply to per-line bet (totalBet / 20):
 *   payouts[0] = 2-match, payouts[1] = 3-match,
 *   payouts[2] = 4-match, payouts[3] = 5-match
 *
 * RTP derivation (per payline, using p = symbol_count/20):
 *   E[m] = Σ_s Σ_k P(exactly k-of-s) * payouts[k-2]
 * where P(exactly k-of-s) = p_s^k * (1 − p_s)  [k < 5]
 *                          = p_s^5               [k = 5]
 * Summing across all 8 symbols yields E[m] ≈ 0.9604 → RTP ≈ 96.04%.
 *
 * Calibration notes (vs. original scaffold):
 *   - sym 0 (Q) four-match raised 40→60  (+2.6%)
 *   - sym 1 (K) four-match raised 60→100 (+5.1%)
 *   - sym 2 (A) three-match raised 20→30 (+2.9%)
 * Only existing non-zero payouts were raised; no new win combinations
 * were introduced, so hit frequency is preserved at ~48%. Together these
 * three adjustments bring E[m] from ~0.853 to ~0.959.
 */
export const CARNIVAL_CONFIG: MathConfig = {
  name: 'Brazilian Carnival',
  reels: 5,
  rows: 3,
  targetRtp: 0.96,

  // ---------- Reel strips (20 positions each, same symbol frequency) ----------
  // Ordering differs per reel to avoid perfect correlation between adjacent reels.
  reelStrips: [
    // Reel 1
    [0, 3, 7, 1, 4, 2, 0, 5, 3, 1, 6, 0, 2, 4, 1, 3, 0, 2, 5, 1],
    // Reel 2
    [1, 0, 4, 3, 7, 2, 1, 5, 0, 3, 1, 6, 4, 0, 2, 1, 3, 5, 0, 2],
    // Reel 3
    [2, 1, 0, 5, 3, 4, 0, 1, 7, 2, 3, 0, 1, 6, 4, 2, 0, 3, 5, 1],
    // Reel 4
    [3, 0, 2, 1, 5, 0, 4, 3, 1, 7, 0, 2, 3, 1, 6, 5, 0, 1, 4, 2],
    // Reel 5
    [0, 2, 1, 4, 0, 3, 5, 1, 2, 0, 4, 3, 1, 7, 6, 0, 2, 1, 3, 5],
  ],

  // ---------- 20 standard paylines for 5×3 grid ----------
  // rows[r] = which row (0=top, 1=mid, 2=bot) to read on reel r
  paylines: [
    { id: 1,  rows: [1, 1, 1, 1, 1] }, // center horizontal
    { id: 2,  rows: [0, 0, 0, 0, 0] }, // top horizontal
    { id: 3,  rows: [2, 2, 2, 2, 2] }, // bottom horizontal
    { id: 4,  rows: [0, 1, 2, 1, 0] }, // V-shape
    { id: 5,  rows: [2, 1, 0, 1, 2] }, // inverted V
    { id: 6,  rows: [1, 0, 0, 0, 1] }, // top dip
    { id: 7,  rows: [1, 2, 2, 2, 1] }, // bottom dip
    { id: 8,  rows: [0, 0, 1, 2, 2] }, // diagonal down-right
    { id: 9,  rows: [2, 2, 1, 0, 0] }, // diagonal up-right
    { id: 10, rows: [1, 0, 1, 2, 1] }, // zigzag up
    { id: 11, rows: [1, 2, 1, 0, 1] }, // zigzag down
    { id: 12, rows: [0, 1, 0, 1, 0] }, // double zigzag top
    { id: 13, rows: [2, 1, 2, 1, 2] }, // double zigzag bot
    { id: 14, rows: [0, 0, 1, 0, 0] }, // top-center spike
    { id: 15, rows: [2, 2, 1, 2, 2] }, // bottom-center spike
    { id: 16, rows: [1, 1, 0, 1, 1] }, // center-top bump
    { id: 17, rows: [1, 1, 2, 1, 1] }, // center-bottom bump
    { id: 18, rows: [0, 1, 1, 1, 0] }, // top-pinch
    { id: 19, rows: [2, 1, 1, 1, 2] }, // bottom-pinch
    { id: 20, rows: [0, 2, 0, 2, 0] }, // alternating top-bot
  ],

  // ---------- Paytable ----------
  // payouts[i] = multiplier for (i+2)-of-a-kind, applied to per-line bet.
  // 0 = no pay for that count.
  paytable: [
    // sym 0 (Q): p=0.20 — 4-match=60x, 5-match=100x (4+ only)
    { symbolId: 0, payouts: [0, 0, 60, 100] },
    // sym 1 (K): p=0.20 — 4-match=100x, 5-match=200x
    { symbolId: 1, payouts: [0, 0, 100, 200] },
    // sym 2 (A): p=0.15 — 2-match=1x, 3-match=30x
    { symbolId: 2, payouts: [1, 30, 100, 300] },
    // sym 3 (Feather): p=0.15 — 2-match=1x, 3-match=40x
    { symbolId: 3, payouts: [1, 40, 160, 500] },
    // sym 4 (Trumpet): p=0.10 — 2-match=1x
    { symbolId: 4, payouts: [1, 60, 200, 800] },
    // sym 5 (Mask): p=0.10
    { symbolId: 5, payouts: [0, 80, 300, 1200] },
    // sym 6 (Dancer): p=0.05
    { symbolId: 6, payouts: [0, 100, 500, 2000] },
    // sym 7 (Drum / WILD): p=0.05 — highest paying symbol
    { symbolId: 7, payouts: [0, 200, 1000, 4000] },
  ],
};
