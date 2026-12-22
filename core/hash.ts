/** Dependency-free hashing that works identically in Node, workers and the browser. */
const K = new Uint32Array(64);
{ // round constants: fractional parts of cube roots of the first 64 primes (exact integer construction)
  let n = 2, i = 0;
  const icbrtFrac = (p: number) => { // floor(cbrt(p) * 2^32) mod 2^32 by integer bisection
    let lo = BigInt(0), hi = BigInt(1) << BigInt(36); const target = BigInt(p) << BigInt(96);
    while (hi - lo > BigInt(1)) { const m = (lo + hi) >> BigInt(1); if (m * m * m <= target) lo = m; else hi = m; }
    return Number(lo & BigInt(0xffffffff));
  };
  while (i < 64) { let prime = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; } if (prime) K[i++] = icbrtFrac(n); n++; }
}
export function sha256(text: string): string {
  const src = new TextEncoder().encode(text);
  const len = src.length, blocks = ((len + 8) >> 6) + 1;
  const data = new Uint8Array(blocks * 64); data.set(src); data[len] = 0x80;
  const dv = new DataView(data.buffer);
  dv.setUint32(data.length - 8, Math.floor((len * 8) / 4294967296)); dv.setUint32(data.length - 4, (len * 8) >>> 0);
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64), rr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let b = 0; b < blocks; b++) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(b * 64 + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], c = w[i - 2];
      w[i] = w[i - 16] + (rr(a, 7) ^ rr(a, 18) ^ (a >>> 3)) + w[i - 7] + (rr(c, 17) ^ rr(c, 19) ^ (c >>> 10));
    }
    let [a, bb, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = bb; bb = a; a = (t1 + t2) >>> 0;
    }
    h[0] += a; h[1] += bb; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  return Array.from(h, (x) => x.toString(16).padStart(8, "0")).join("");
}
/** JSON with recursively sorted keys; the canonical form for every hash in the project. */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "null";
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(",")}}`;
}
export const hashObject = (v: unknown) => sha256(canonicalJson(v));

/** Fast rolling digest of the event stream (2x32-bit multiply-xor lanes). Not cryptographic. */
export class EventDigest {
  private a = 0x811c9dc5; private b = 0x01000193; count = 0;
  add(x: number) {
    const lo = x | 0, hi = Math.floor(x / 4294967296) | 0;
    this.a = Math.imul(this.a ^ lo, 0x01000193); this.a ^= this.a >>> 15;
    this.b = Math.imul(this.b ^ lo ^ (hi + 0x9e3779b9), 0x85ebca6b); this.b ^= this.b >>> 13;
  }
  hex() { return (this.a >>> 0).toString(16).padStart(8, "0") + (this.b >>> 0).toString(16).padStart(8, "0"); }
}
