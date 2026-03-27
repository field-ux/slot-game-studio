// Game server REST client
// Connects to @slot-studio/game-server running on localhost:3200 (proxied via /api)

import type { SpinRequest, SpinResult, BalanceResponse } from '../types';

const BASE_URL = '/api';

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const resp = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  });

  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    throw new Error(`API ${resp.status}: ${body || resp.statusText}`);
  }

  return resp.json() as Promise<T>;
}

export class GameAPI {
  async getBalance(): Promise<BalanceResponse> {
    try {
      return await apiFetch<BalanceResponse>('/balance');
    } catch {
      // Game server balance endpoint not yet wired (CAS-4) — return demo balance
      return { balance: 1000.00, currency: 'BRL' };
    }
  }

  async spin(req: SpinRequest): Promise<SpinResult> {
    try {
      return await apiFetch<SpinResult>('/spin', {
        method: 'POST',
        body: JSON.stringify(req),
      });
    } catch {
      // Game server spin not yet wired (CAS-4) — use local mock for development
      return mockSpin(req);
    }
  }
}

// ---- Mock spin for development (until game-server CAS-4 is wired) ----

import { REEL_STRIPS, VISIBLE_ROWS, REEL_COUNT, PAYTABLE, PAYLINES, SCATTER_ID, WILD_ID } from '../config';

function mockSpin(req: SpinRequest): SpinResult {
  // Pick random stop positions
  const stops = REEL_STRIPS.map((strip) => Math.floor(Math.random() * strip.length));

  // Resolve grid[reel][row]
  const grid: number[][] = REEL_STRIPS.map((strip, reel) => {
    const stop = stops[reel];
    return Array.from({ length: VISIBLE_ROWS }, (_, row) => strip[(stop + row) % strip.length]);
  });

  // Evaluate paylines
  const wins = evaluateGrid(grid, req.betAmount);
  const totalPayout = wins.reduce((sum, w) => sum + w.payout, 0);

  return {
    grid,
    wins,
    totalPayout,
    auditHash: btoa(`mock:${Date.now()}:${stops.join(',')}`),
  };
}

function evaluateGrid(grid: number[][], betAmount: number): SpinResult['wins'] {
  const wins: SpinResult['wins'] = [];
  const lineBet = betAmount / PAYLINES.length;

  for (const payline of PAYLINES) {
    const symbolsOnLine = payline.rows.map((row, reel) => grid[reel][row]);
    const firstSym = symbolsOnLine[0] === WILD_ID ? symbolsOnLine.find((s) => s !== WILD_ID) ?? WILD_ID : symbolsOnLine[0];

    let count = 0;
    for (let reel = 0; reel < REEL_COUNT; reel++) {
      const sym = symbolsOnLine[reel];
      if (sym === firstSym || sym === WILD_ID) {
        count++;
      } else {
        break;
      }
    }

    if (count < 2) continue;

    const payouts = PAYTABLE[firstSym];
    if (!payouts) continue;
    const multiplier = payouts[count - 2] ?? 0;
    if (multiplier === 0) continue;

    wins.push({ paylineId: payline.id, symbolId: firstSym, count, payout: lineBet * multiplier });
  }

  // Scatter evaluation (counts across all reels regardless of position)
  let scatterCount = 0;
  for (let reel = 0; reel < REEL_COUNT; reel++) {
    for (let row = 0; row < VISIBLE_ROWS; row++) {
      if (grid[reel][row] === SCATTER_ID) scatterCount++;
    }
  }
  if (scatterCount >= 3) {
    const scatterPays: Record<number, number> = { 3: 5, 4: 20, 5: 50 };
    const multiplier = scatterPays[scatterCount] ?? 0;
    if (multiplier > 0) {
      wins.push({ paylineId: -1, symbolId: SCATTER_ID, count: scatterCount, payout: betAmount * multiplier });
    }
  }

  return wins;
}
