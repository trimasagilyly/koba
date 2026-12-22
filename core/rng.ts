/**
 * Deterministic PRNG: xoshiro128** (Blackman & Vigna), seeded by SplitMix32.
 *
 * Substreams are KEYED, not sequential: `keyed(seed, stream, a, b)` returns a generator
 * that depends only on its key. Agent 17's decision draws at step 900 are therefore the
 * same in the control and the treatment run even if earlier behaviour diverged. This is
 * what makes common-random-number (CRN) pairing effective.
 */
export const STREAM = { WEALTH: 1, TRAITS: 2, ACTIVATION: 3, ORDERING: 4, DECISION: 5, FUNDAMENTAL: 6, SHOCK: 7, DESIGN: 8, VOLATILITY: 9, SWITCHING: 10, FLOW: 11 } as const;

const rotl = (x: number, k: number) => (x << k) | (x >>> (32 - k));
const fmix = (h: number) => {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
};

export class Rng {
  private s0 = 1; private s1 = 2; private s2 = 3; private s3 = 4;

  /** Re-key in place (no allocation) and return this. */
  key(seed: number, stream: number, a = 0, b = 0): this {
    let x = fmix((seed ^ Math.imul(stream, 0x9e3779b1)) | 0);
    x = fmix((x + Math.imul(a, 0x27d4eb2f)) | 0);
    x = fmix((x ^ Math.imul(b + 1, 0x165667b1)) | 0);
    let y = fmix((seed + Math.imul(stream + 1, 0x6c62272e)) | 0);
    y = fmix((y ^ Math.imul(b + 7, 0x2545f491)) | 0);
    y = fmix((y + Math.imul(a + 3, 0x5bd1e995)) | 0);
    this.s0 = fmix(x + 0x9e3779b9); this.s1 = fmix(y + 0x3c6ef372);
    this.s2 = fmix(x + 0xdaa66d2b); this.s3 = fmix(y + 0x78dde6e4) | 1;
    return this;
  }
  uint32(): number {
    const r = Math.imul(rotl(Math.imul(this.s1, 5), 7), 9) >>> 0;
    const t = this.s1 << 9;
    this.s2 ^= this.s0; this.s3 ^= this.s1; this.s1 ^= this.s2; this.s0 ^= this.s3;
    this.s2 ^= t; this.s3 = rotl(this.s3, 11);
    return r;
  }
  /** Uniform on the open interval (0,1), 32-bit resolution. */
  uniform(): number { return (this.uint32() + 0.5) / 4294967296; }
  /** Unbiased integer in [0,n) by rejection. */
  int(n: number): number {
    const limit = 4294967296 - (4294967296 % n);
    let x = this.uint32();
    while (x >= limit) x = this.uint32();
    return x % n;
  }
  normal(): number { return Math.sqrt(-2 * Math.log(this.uniform())) * Math.cos(2 * Math.PI * this.uniform()); }
  exponential(mean: number): number { return -mean * Math.log(this.uniform()); }
  /** Fisher-Yates, in place, first `n` entries. */
  shuffle<T extends { [i: number]: number }>(xs: T, n: number): T {
    for (let i = n - 1; i > 0; i--) { const j = this.int(i + 1); const t = xs[i]; xs[i] = xs[j]; xs[j] = t; }
    return xs;
  }
}
export const keyed = (seed: number, stream: number, a = 0, b = 0) => new Rng().key(seed, stream, a, b);
/** Derive a child seed (31-bit, non-zero) for replication r. */
export const deriveSeed = (master: number, r: number, cell = 0) => (keyed(master, STREAM.DESIGN, r, cell).uint32() >>> 1) || 1;
