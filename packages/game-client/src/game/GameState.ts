// Game state machine
// States: IDLE → SPINNING → WIN_PRESENTATION → IDLE
//                        ↘ FREE_SPINS_TRANSITION → FREE_SPINS → (loop back to SPINNING)
//                                                             → FREE_SPINS_END → IDLE

export type GameState =
  | 'IDLE'
  | 'SPINNING'
  | 'WIN_PRESENTATION'
  | 'FREE_SPINS_TRANSITION'
  | 'FREE_SPINS'
  | 'FREE_SPINS_END';

type Transition = Record<GameState, GameState[]>;

const ALLOWED_TRANSITIONS: Transition = {
  IDLE:                 ['SPINNING'],
  SPINNING:             ['WIN_PRESENTATION', 'IDLE', 'FREE_SPINS_TRANSITION'],
  WIN_PRESENTATION:     ['IDLE', 'FREE_SPINS_TRANSITION'],
  FREE_SPINS_TRANSITION:['FREE_SPINS'],
  FREE_SPINS:           ['SPINNING'],
  FREE_SPINS_END:       ['IDLE'],
};

type StateChangeListener = (next: GameState, prev: GameState) => void;

export class GameStateMachine {
  private _state: GameState = 'IDLE';
  private listeners: StateChangeListener[] = [];

  get state(): GameState {
    return this._state;
  }

  is(state: GameState): boolean {
    return this._state === state;
  }

  canTransition(to: GameState): boolean {
    return ALLOWED_TRANSITIONS[this._state].includes(to);
  }

  transition(to: GameState): void {
    if (!this.canTransition(to)) {
      throw new Error(`Invalid transition: ${this._state} → ${to}`);
    }
    const prev = this._state;
    this._state = to;
    for (const fn of this.listeners) fn(to, prev);
  }

  onChange(fn: StateChangeListener): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }
}
