import { randomBytes, createHash } from 'crypto';

export interface RNGProvider {
  /** Returns a cryptographically secure integer in [0, max) */
  nextInt(max: number): number;
  /** Returns a cryptographically secure float in [0, 1) */
  nextFloat(): number;
}

/**
 * Cryptographically secure RNG backed by Node.js crypto.randomBytes.
 *
 * Uses a refillable internal buffer (default 64 KB) to amortize syscall
 * overhead — critical when running 10M+ spin simulations.
 *
 * Rejection sampling is used for nextInt() to guarantee a perfectly
 * uniform distribution with no modulo bias.
 */
export class CryptoRNG implements RNGProvider {
  private buffer: Buffer;
  private pos: number;
  private readonly bufSize: number;

  constructor(bufferSize = 65536) {
    this.bufSize = bufferSize;
    this.buffer = randomBytes(bufferSize);
    this.pos = 0;
  }

  private readUInt32(): number {
    if (this.pos + 4 > this.bufSize) {
      this.buffer = randomBytes(this.bufSize);
      this.pos = 0;
    }
    const value = this.buffer.readUInt32BE(this.pos);
    this.pos += 4;
    return value;
  }

  /**
   * Returns a uniformly distributed integer in [0, max).
   * Rejection sampling eliminates modulo bias.
   */
  nextInt(max: number): number {
    if (!Number.isInteger(max) || max <= 0) {
      throw new RangeError(`max must be a positive integer, got ${max}`);
    }
    // Largest multiple of max that fits in uint32 range
    const MAX_UINT32 = 0x100000000;
    const threshold = MAX_UINT32 - (MAX_UINT32 % max);
    let value: number;
    do {
      value = this.readUInt32();
    } while (value >= threshold);
    return value % max;
  }

  /** Returns a uniformly distributed float in [0, 1) with 32 bits of randomness. */
  nextFloat(): number {
    return this.readUInt32() / 0x100000000;
  }
}

/** SHA-256 hex digest used for spin audit trails. */
export function auditHash(data: string): string {
  return createHash('sha256').update(data).digest('hex');
}

/**
 * Fast deterministic PRNG based on xorshift32.
 * NOT cryptographically secure — use only for simulation and statistical testing.
 * Produces a full period of 2^32 - 1 values.
 */
export class SeededRNG implements RNGProvider {
  private state: number;

  constructor(seed: number) {
    // Ensure non-zero initial state
    this.state = (seed >>> 0) || 0xdeadbeef;
  }

  private next(): number {
    let x = this.state;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.state = x >>> 0;
    return this.state;
  }

  nextInt(max: number): number {
    if (!Number.isInteger(max) || max <= 0) {
      throw new RangeError(`max must be a positive integer, got ${max}`);
    }
    const MAX_UINT32 = 0x100000000;
    const threshold = MAX_UINT32 - (MAX_UINT32 % max);
    let value: number;
    do {
      value = this.next();
    } while (value >= threshold);
    return value % max;
  }

  nextFloat(): number {
    return this.next() / 0x100000000;
  }
}
