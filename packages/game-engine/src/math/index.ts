// Math engine — paytable definitions, RTP calculations, volatility models
// Full implementation: CAS-4

/** Symbol identifier (0 = lowest value, higher = more valuable) */
export type SymbolId = number;

export interface PaylineDefinition {
  id: number;
  /** Row indices per reel column, e.g. [1,1,1,1,1] = middle row */
  rows: number[];
}

export interface PaytableEntry {
  symbolId: SymbolId;
  /** Payout multipliers indexed by match count (index = count - 2) */
  payouts: number[];
}

export interface MathConfig {
  name: string;
  /** Number of reels */
  reels: number;
  /** Number of rows visible on screen */
  rows: number;
  /** Symbol strips per reel (weighted) */
  reelStrips: SymbolId[][];
  paylines: PaylineDefinition[];
  paytable: PaytableEntry[];
  /** Target Return to Player, e.g. 0.96 for 96% */
  targetRtp: number;
}

// Placeholder types — full math engine implemented in CAS-4
export class MathEngine {
  constructor(_config: MathConfig) {
    throw new Error('Not implemented — see CAS-4');
  }
}
