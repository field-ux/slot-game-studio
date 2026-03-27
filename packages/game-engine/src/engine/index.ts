import { CryptoRNG, RNGProvider, auditHash } from '../rng/index';
import { MathConfig, MathEngine, WinEntry, ScatterWin } from '../math/index';

export { WinEntry, ScatterWin } from '../math/index';

/** Lifecycle phases of a single spin. */
export type GamePhase = 'idle' | 'spinning' | 'evaluating' | 'presenting';

export interface SpinRequest {
  /** Total wager for this spin */
  betAmount: number;
  /** Optional label attached to the audit hash (e.g. session ID) */
  auditSeed?: string;
}

export interface SpinResult {
  /** Symbol grid: result[reel][row] (0=top row) */
  grid: number[][];
  /** Stop index used for each reel */
  stops: number[];
  /** Winning payline entries (paylineId -1 = scatter win) */
  wins: WinEntry[];
  /** Sum of all win payouts in same units as betAmount */
  totalPayout: number;
  /** SHA-256 of {stops, wins, betAmount, auditSeed} for regulatory audit trail */
  auditHash: string;
}

/**
 * Server-authoritative slot spin engine.
 *
 * All game state is computed server-side; the client receives only the
 * final SpinResult and renders it. This makes the outcome tamper-proof.
 *
 * Spin lifecycle: idle → spinning → evaluating → presenting → idle
 *
 * Inject a SeededRNG for reproducible statistical simulations.
 * Default is CryptoRNG for production use.
 */
export class SlotEngine {
  private readonly rng: RNGProvider;
  private readonly math: MathEngine;
  private _phase: GamePhase = 'idle';

  constructor(config: MathConfig, rng?: RNGProvider) {
    this.rng = rng ?? new CryptoRNG();
    this.math = new MathEngine(config);
  }

  get phase(): GamePhase {
    return this._phase;
  }

  get config(): MathConfig {
    return this.math.config;
  }

  spin(request: SpinRequest): SpinResult {
    const { betAmount, auditSeed } = request;
    if (betAmount <= 0) throw new RangeError('betAmount must be positive');

    // spinning: pick a cryptographically random stop for each reel
    this._phase = 'spinning';
    const stops = this.math.config.reelStrips.map((strip) =>
      this.rng.nextInt(strip.length),
    );

    // evaluating: resolve grid, payline wins, and scatter wins
    this._phase = 'evaluating';
    const grid = this.math.resolveGrid(stops);
    const paylineWins = this.math.evaluateGrid(grid, betAmount);

    const scatterWin: ScatterWin | null = this.math.evaluateScatter(grid, betAmount);
    const wins: WinEntry[] = [...paylineWins];
    if (scatterWin !== null) {
      wins.push({
        paylineId: -1,
        symbolId: scatterWin.symbolId,
        count: scatterWin.count,
        payout: scatterWin.payout,
      });
    }

    const totalPayout = wins.reduce((sum, w) => sum + w.payout, 0);

    // Build audit hash over the full outcome (stops + wins + wager)
    const auditPayload = JSON.stringify({
      stops,
      wins,
      betAmount,
      auditSeed: auditSeed ?? null,
    });

    // presenting: assemble result
    this._phase = 'presenting';
    const result: SpinResult = {
      grid,
      stops,
      wins,
      totalPayout,
      auditHash: auditHash(auditPayload),
    };

    this._phase = 'idle';
    return result;
  }
}
