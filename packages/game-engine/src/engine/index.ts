// Slot game engine — spin resolution, reel stop determination, win evaluation
// Full implementation: CAS-4

export interface SpinRequest {
  betAmount: number;
  /** Optional: seed for deterministic replay / audit */
  auditSeed?: string;
}

export interface SpinResult {
  /** Which symbol landed on each [reel][row] position */
  grid: number[][];
  /** Active payline wins */
  wins: WinEntry[];
  /** Total payout amount */
  totalPayout: number;
  /** RNG state hash for audit trail */
  auditHash: string;
}

export interface WinEntry {
  paylineId: number;
  symbolId: number;
  count: number;
  payout: number;
}

// Placeholder — full implementation in CAS-4
export class SlotEngine {
  spin(_request: SpinRequest): SpinResult {
    throw new Error('Not implemented — see CAS-4');
  }
}
