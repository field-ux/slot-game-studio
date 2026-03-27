// Shared types for the slot game client
// Mirrors server-side SpinResult / WinEntry shapes from game-engine

export interface WinEntry {
  paylineId: number;
  symbolId: number;
  count: number;
  payout: number;
}

export interface SpinResult {
  grid: number[][];
  wins: WinEntry[];
  totalPayout: number;
  auditHash: string;
}

export interface BalanceResponse {
  balance: number;
  currency: string;
}

export interface SpinRequest {
  betAmount: number;
}

// ---- Carnival symbol metadata ----

export interface SymbolDef {
  id: number;
  name: string;
  label: string;
  /** Background fill colour for placeholder rendering */
  color: number;
  /** Accent/text colour */
  textColor: number;
  isWild: boolean;
  isScatter: boolean;
}

// ---- Payline ----

export interface PaylineDefinition {
  id: number;
  /** Row index (0=top, 1=mid, 2=bottom) for each of the 5 reels */
  rows: number[];
  color: number;
}

// ---- Free spins award ----

export interface FreeSpinsAward {
  count: number;
  multiplier: number;
}

// ---- Game events emitted by GameController ----

export type GameEventType =
  | 'spin_start'
  | 'spin_result'
  | 'win_start'
  | 'win_end'
  | 'free_spins_start'
  | 'free_spins_end'
  | 'balance_update'
  | 'error';

export interface GameEvent {
  type: GameEventType;
  payload?: unknown;
}
