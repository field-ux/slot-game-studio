// RNG module — cryptographically secure random number generation
// Full implementation: CAS-4

export interface RNGProvider {
  /** Returns a cryptographically secure integer in [0, max) */
  nextInt(max: number): number;
  /** Returns a cryptographically secure float in [0, 1) */
  nextFloat(): number;
}

// Placeholder — implemented in CAS-4
export class CryptoRNG implements RNGProvider {
  nextInt(_max: number): number {
    throw new Error('Not implemented — see CAS-4');
  }
  nextFloat(): number {
    throw new Error('Not implemented — see CAS-4');
  }
}
