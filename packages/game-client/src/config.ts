// Carnival slot game configuration
// Brazilian Carnaval theme — symbols, paylines, reel strips, bet ladder

import type { SymbolDef, PaylineDefinition } from './types';

// ---- Symbol definitions (0=lowest, 8=scatter) ----

export const SYMBOLS: SymbolDef[] = [
  { id: 0, name: 'coin',     label: '🪙',  color: 0xc0a060, textColor: 0xffffff, isWild: false, isScatter: false },
  { id: 1, name: 'berimbau', label: '🎵',  color: 0x8b5a2b, textColor: 0xffd700, isWild: false, isScatter: false },
  { id: 2, name: 'mask',     label: '🎭',  color: 0x9b2335, textColor: 0xffffff, isWild: false, isScatter: false },
  { id: 3, name: 'drum',     label: '🥁',  color: 0xcc6600, textColor: 0xffffff, isWild: false, isScatter: false },
  { id: 4, name: 'feather',  label: '🪶',  color: 0x006633, textColor: 0xffd700, isWild: false, isScatter: false },
  { id: 5, name: 'parrot',   label: '🦜',  color: 0x006699, textColor: 0xffffff, isWild: false, isScatter: false },
  { id: 6, name: 'dancer',   label: '💃',  color: 0x990066, textColor: 0xffd700, isWild: false, isScatter: false },
  { id: 7, name: 'wild',     label: 'WILD', color: 0xcc0000, textColor: 0xffd700, isWild: true,  isScatter: false },
  { id: 8, name: 'scatter',  label: 'BÔNUS', color: 0x4400cc, textColor: 0xffd700, isWild: false, isScatter: true  },
];

export const WILD_ID    = 7;
export const SCATTER_ID = 8;

// ---- Paytable: multipliers indexed by (matchCount - 2) ----
// payouts[0]=2x, payouts[1]=3x, payouts[2]=4x, payouts[3]=5x
// 0 = no pay for that count
export const PAYTABLE: Record<number, number[]> = {
  0: [0,  2,   5,  10],  // coin
  1: [0,  3,   8,  15],  // berimbau
  2: [0,  5,  12,  25],  // mask
  3: [0,  8,  20,  40],  // drum
  4: [0, 10,  30,  60],  // feather
  5: [0, 15,  50, 100],  // parrot
  6: [0, 25, 100, 250],  // dancer
  7: [0, 30, 150, 500],  // wild (also substitutes)
  8: [0,  0,   0,   0],  // scatter — handled separately
};

// Scatter pays by total scatter count across all reels
export const SCATTER_PAYS: Record<number, number> = {
  3: 5,   // 3 scatters → 5× total bet
  4: 20,  // 4 scatters → 20× total bet
  5: 50,  // 5 scatters → 50× total bet
};

export const FREE_SPINS_TRIGGER_COUNT = 3;
export const FREE_SPINS_COUNT = 10;
export const FREE_SPINS_MULTIPLIER = 3;

// ---- Reel layout ----

export const REEL_COUNT    = 5;
export const VISIBLE_ROWS  = 3;
export const PAYLINE_COUNT = 20;

// ---- Payline definitions (5-reel, 3-row) ----
// rows[reel] = which row (0=top, 1=mid, 2=bot) is active for that reel

export const PAYLINES: PaylineDefinition[] = [
  // Horizontals
  { id:  1, rows: [1, 1, 1, 1, 1], color: 0xff4444 }, // middle
  { id:  2, rows: [0, 0, 0, 0, 0], color: 0x44ff44 }, // top
  { id:  3, rows: [2, 2, 2, 2, 2], color: 0x4444ff }, // bottom

  // V-shapes
  { id:  4, rows: [0, 1, 2, 1, 0], color: 0xffaa00 },
  { id:  5, rows: [2, 1, 0, 1, 2], color: 0xaa00ff },

  // Zigzags
  { id:  6, rows: [0, 0, 1, 2, 2], color: 0x00ffff },
  { id:  7, rows: [2, 2, 1, 0, 0], color: 0xff00ff },
  { id:  8, rows: [0, 1, 1, 1, 0], color: 0xff8800 },
  { id:  9, rows: [2, 1, 1, 1, 2], color: 0x00ff88 },
  { id: 10, rows: [1, 0, 0, 0, 1], color: 0x8800ff },

  // Stairs up
  { id: 11, rows: [2, 2, 1, 0, 0], color: 0xff0088 },
  { id: 12, rows: [0, 0, 1, 2, 2], color: 0x0088ff },

  // Diagonal
  { id: 13, rows: [0, 1, 2, 1, 0], color: 0xffff00 },
  { id: 14, rows: [2, 1, 0, 1, 2], color: 0x00ffaa },

  // Complex
  { id: 15, rows: [1, 2, 2, 2, 1], color: 0xaaff00 },
  { id: 16, rows: [1, 0, 0, 0, 1], color: 0xff4400 },
  { id: 17, rows: [0, 2, 0, 2, 0], color: 0x44aaff },
  { id: 18, rows: [2, 0, 2, 0, 2], color: 0xaa44ff },
  { id: 19, rows: [1, 2, 1, 0, 1], color: 0xff44aa },
  { id: 20, rows: [1, 0, 1, 2, 1], color: 0x44ffaa },
];

// ---- Reel strips (symbol IDs, higher repetition = higher frequency) ----
// Target ~96% RTP with Brazilian carnival theme weighting

export const REEL_STRIPS: number[][] = [
  // Reel 1
  [0,0,1,2,7,0,1,3,0,1,4,0,1,2,8,3,0,1,5,0,2,1,6,0,1,3,0,2,1,4,0,1,2,3,0,1],
  // Reel 2
  [0,1,0,2,1,8,0,3,1,0,7,1,2,0,4,1,0,2,5,1,0,3,1,2,0,6,1,0,2,3,1,0,2,4,1,0],
  // Reel 3 (middle reel, slightly more wilds/scatters for excitement)
  [0,1,2,0,3,1,8,0,2,7,1,0,4,2,0,1,5,0,2,1,3,0,2,6,0,1,2,0,8,3,1,0,2,1,4,0],
  // Reel 4
  [0,1,0,2,1,0,3,7,1,0,2,1,4,0,1,8,2,0,5,1,0,2,1,3,0,2,6,1,0,2,1,3,0,2,4,1],
  // Reel 5
  [0,0,1,2,0,1,3,0,2,4,0,1,8,2,0,7,1,3,0,2,5,0,1,2,3,0,1,6,0,2,1,0,3,2,1,0],
];

// ---- Bet ladder (in credits) ----

export const BET_OPTIONS = [0.20, 0.40, 0.80, 1.00, 2.00, 4.00, 5.00, 10.00, 20.00, 50.00];
export const DEFAULT_BET_INDEX = 3; // 1.00

// ---- Visual layout constants ----

export const SYMBOL_WIDTH   = 110;
export const SYMBOL_HEIGHT  = 100;
export const SYMBOL_GAP     = 6;
export const SYMBOL_STRIDE  = SYMBOL_HEIGHT + SYMBOL_GAP; // 106

export const REEL_GAP       = 12;
export const REEL_INNER_PAD = 4;

export const GAME_WIDTH     = REEL_COUNT * SYMBOL_WIDTH + (REEL_COUNT - 1) * REEL_GAP + REEL_INNER_PAD * 2;  // 588
export const GAME_HEIGHT    = 720;

// Reel window top offset (pixels from top of stage)
export const REEL_AREA_TOP    = 120;
export const REEL_AREA_HEIGHT = VISIBLE_ROWS * SYMBOL_STRIDE + SYMBOL_GAP; // 324

// UI strip heights
export const HEADER_HEIGHT = 100;
export const FOOTER_HEIGHT = GAME_HEIGHT - REEL_AREA_TOP - REEL_AREA_HEIGHT - 20; // ~276

// ---- Animation constants ----

export const SPIN_SPEED_MAX      = 40;   // px per frame at full speed
export const SPIN_ACCEL_FRAMES   = 15;   // frames to reach max speed
export const SPIN_MIN_DURATION   = 40;   // minimum frames before stopping
export const REEL_STOP_DELAY     = 8;    // frames between reel stops (left to right)
export const BOUNCE_OVERSHOOT    = 12;   // px overshoot for snap bounce
export const BOUNCE_FRAMES       = 8;    // frames for bounce back
export const WIN_FLASH_COUNT     = 3;    // number of win flash cycles
export const WIN_FLASH_DURATION  = 30;   // frames per flash cycle
export const WIN_DISPLAY_FRAMES  = 180;  // total frames to show win sequence

// Win celebration tiers (multiples of bet amount)
export const WIN_TIER_MEDIUM     = 10;   // ≥10× bet → coin shower added
export const WIN_TIER_BIG        = 50;   // ≥50× bet → screen flash + burst
export const WIN_TIER_MEGA       = 100;  // ≥100× bet → full carnival explosion

// Ambient atmosphere
export const AMBIENT_CONFETTI_COUNT = 18;   // drifting background confetti pieces
export const AMBIENT_LIGHT_COUNT    = 20;   // twinkling edge lights

// Reel anticipation (last reel slows dramatically on a win)
export const ANTICIPATION_SLOW_FRAMES = 15;  // frames to decelerate to anticipation speed
export const ANTICIPATION_HOLD_FRAMES = 30;  // frames held at slow speed
export const ANTICIPATION_SPEED       = 5;   // px/frame during anticipation

// Bonus round transition
export const BONUS_TRANSITION_FRAMES  = 35;  // scale-in animation for free spins overlay

// Free spins counter bounce
export const FS_COUNTER_BOUNCE_FRAMES = 14;  // bounce duration when counter updates

// Visual quality — "high" enables bloom + motion blur; "low" skips them
export let visualQuality: 'high' | 'low' = 'high';
export function setVisualQuality(q: 'high' | 'low'): void { visualQuality = q; }
