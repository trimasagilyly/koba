/** Descriptive statistics and distributional measures. Inference lives in research/ (Python). */
export const sum = (x: ArrayLike<number>) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i]; return s; };
export const mean = (x: ArrayLike<number>) => (x.length ? sum(x) / x.length : NaN);
/** Sample variance (n-1). */
export function variance(x: ArrayLike<number>) { if (x.length < 2) return NaN; const m = mean(x); let s = 0; for (let i = 0; i < x.length; i++) s += (x[i] - m) ** 2; return s / (x.length - 1); }
export const std = (x: ArrayLike<number>) => Math.sqrt(variance(x));
/** Linear-interpolation quantile (R type 7). */
export function quantile(x: ArrayLike<number>, p: number) {
  if (!x.length) return NaN;
  const s = Float64Array.from(x).sort(), h = (s.length - 1) * p, i = Math.floor(h);
  return s[i] + (h - i) * ((s[i + 1] ?? s[i]) - s[i]);
}
export function acf(x: ArrayLike<number>, lag: number) {
  if (x.length <= lag + 1) return NaN;
  const m = mean(x); let n = 0, d = 0;
  for (let i = 0; i < x.length; i++) { d += (x[i] - m) ** 2; if (i >= lag) n += (x[i] - m) * (x[i - lag] - m); }
  return d === 0 ? NaN : n / d;
}
export function excessKurtosis(x: ArrayLike<number>) {
  const m = mean(x), n = x.length; let a = 0, b = 0;
  for (let i = 0; i < n; i++) { const d = (x[i] - m) ** 2; a += d; b += d * d; }
  return n < 4 || a === 0 ? NaN : (n * b) / (a * a) - 3;
}
export const logReturns = (p: ArrayLike<number>) => Array.from({ length: Math.max(0, p.length - 1) }, (_, i) => Math.log(p[i + 1] / p[i]));
export const simpleReturns = (p: ArrayLike<number>) => Array.from({ length: Math.max(0, p.length - 1) }, (_, i) => p[i + 1] / p[i] - 1);
/** Largest peak-to-trough loss as a positive fraction. */
export function maxDrawdown(p: ArrayLike<number>) { let peak = -Infinity, dd = 0; for (let i = 0; i < p.length; i++) { peak = Math.max(peak, p[i]); dd = Math.max(dd, 1 - p[i] / peak); } return dd; }
/** Historical-simulation VaR: loss (positive) not exceeded with probability `level`, over the horizon of `returns`. */
export const valueAtRisk = (returns: ArrayLike<number>, level: number) => -quantile(returns, 1 - level);
/** Mean loss in the tail at or beyond VaR. */
export function expectedShortfall(returns: ArrayLike<number>, level: number) {
  if (!returns.length) return NaN;
  const q = quantile(returns, 1 - level), tail = Array.from(returns).filter((r) => r <= q);
  return -mean(tail);
}
export const downsideDeviation = (r: ArrayLike<number>, target = 0) => { let s = 0; for (let i = 0; i < r.length; i++) s += Math.min(0, r[i] - target) ** 2; return Math.sqrt(s / r.length); };
export function correlation(x: ArrayLike<number>, y: ArrayLike<number>) {
  const mx = mean(x), my = mean(y); let a = 0, b = 0, c = 0;
  for (let i = 0; i < x.length; i++) { a += (x[i] - mx) * (y[i] - my); b += (x[i] - mx) ** 2; c += (y[i] - my) ** 2; }
  return a / Math.sqrt(b * c);
}

// ---- wealth distribution (input: one NAV per agent; negatives are clamped to 0 and must be reported as insolvent) ----
const clampSort = (w: ArrayLike<number>) => Float64Array.from(w, (v) => Math.max(0, v)).sort();
export function gini(w: ArrayLike<number>) {
  const s = clampSort(w), n = s.length, tot = sum(s); if (!n || tot === 0) return NaN;
  let a = 0; for (let i = 0; i < n; i++) a += (i + 1) * s[i];
  return (2 * a) / (n * tot) - (n + 1) / n;
}
/** `points`+1 pairs of (population share, cumulative wealth share), poorest first. */
export function lorenz(w: ArrayLike<number>, points = 100): [number, number][] {
  const s = clampSort(w), n = s.length, tot = sum(s), c = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) c[i + 1] = c[i] + s[i];
  return Array.from({ length: points + 1 }, (_, k) => { const h = (k / points) * n, i = Math.floor(h); return [k / points, (c[i] + (h - i) * ((c[i + 1] ?? c[i]) - c[i])) / tot]; });
}
/** Share of wealth held by the richest `frac` (fractional agent interpolated). */
export function topShare(w: ArrayLike<number>, frac: number) {
  const s = clampSort(w).reverse(), k = frac * s.length, i = Math.floor(k);
  let a = 0; for (let j = 0; j < i; j++) a += s[j];
  return (a + (k - i) * (s[i] ?? 0)) / sum(s);
}
/** Theil T index and its exact within/between-group decomposition. */
export function theil(w: ArrayLike<number>, group: ArrayLike<number>) {
  const n = w.length, tot = sum(Float64Array.from(w, (v) => Math.max(0, v))), mu = tot / n, g = new Map<number, { n: number; s: number }>();
  let total = 0;
  for (let i = 0; i < n; i++) { const v = Math.max(0, w[i]); if (v > 0) total += (v / mu) * Math.log(v / mu) / n; const e = g.get(group[i]) ?? { n: 0, s: 0 }; e.n++; e.s += v; g.set(group[i], e); }
  let between = 0; for (const e of g.values()) if (e.s > 0) between += (e.s / tot) * Math.log((e.s / tot) / (e.n / n));
  return { total, between, within: total - between };
}

// ---- indicators ----
/** RSI from average gain/loss. A flat series has no directional pressure: 50, not 100. */
export const rsiFrom = (gain: number, loss: number) => (gain + loss <= 0 ? 50 : (100 * gain) / (gain + loss));
export function rsi(p: ArrayLike<number>, period = 14) {
  if (p.length < period + 1) return NaN;
  let g = 0, l = 0;
  for (let i = p.length - period; i < p.length; i++) { const d = p[i] - p[i - 1]; if (d > 0) g += d; else l -= d; }
  return rsiFrom(g, l);
}
