/**
 * Agent strategies. Formal decision rules are documented in docs/SCIENTIFIC_MODEL.md section 5.
 * Strategies see only `MarketView` (public data) plus, for value investors, a delayed noisy
 * signal of fundamental value. They never branch on the settlement rule: any effect of
 * settlement reaches them solely through available cash and shares.
 */
import { BUY, SELL, type Side } from "./book.ts";
import type { AgentType, SimConfig } from "./config.ts";
import type { Exchange } from "./exchange.ts";
import type { Ledger } from "./ledger.ts";
import type { Rng } from "./rng.ts";

export interface MarketView {
  /** Two-sided midpoint, else last trade / reference price. */ ref(s: number): number;
  bestBid(s: number): number; bestAsk(s: number): number; tick(s: number): number;
  /** EWMA volatility of log mid returns, per sqrt(minute). */ volPerMinute(s: number): number;
  volBaseline(s: number): number;
  /** log(EMA fast / EMA slow) for horizon pair h. */ trend(s: number, h: number): number;
  rsi(s: number): number;
  capWeight(s: number): number;
  /** Probability that a noise trader buys. */ noiseBuyShare(): number;
}
export interface Traits { bias: number; threshold: number; horizon: number; watch: Int32Array; targetInventory: Float64Array }
export interface Ctx {
  cfg: SimConfig; ex: Exchange; ledger: Ledger; view: MarketView; rng: Rng; stepsPerMinute: number; tradingMinutesPerDay: number;
  fundamentalSignal(a: number, s: number): number;
  order(a: number, s: number, side: Side, qty: number, price: number | null, ttlMinutes?: number): void;
  cancel(orderId: number): void;
  /** Adaptive makers only. */ makerPaused(a: number): boolean;
  adverseTicks(a: number, s: number, mid: number, inventory: number, tick: number): number;
  /** Called when a desired sale/purchase had to shrink although unsettled assets would have covered it. */
  settlementBlocked(a: number, side: Side, wanted: number, got: number, price: number): void;
}
type Strategy = (a: number, t: Traits, c: Ctx) => void;

const nav = (a: number, c: Ctx) => c.ledger.nav(a, c.ex.lastPrice);
/** Convert a notional to whole lots with unbiased stochastic rounding (small investors still trade). */
const toLots = (notional: number, price: number, c: Ctx) => { const l = c.cfg.rules.lotSize; return Math.floor(Math.max(0, notional) / (price * l) + c.rng.uniform()) * l; };

/** Apply cash, inventory and concentration limits, then submit. */
function trade(a: number, s: number, side: Side, wanted: number, price: number | null, c: Ctx, ttl?: number) {
  const { ledger: L, ex, cfg } = c, lot = cfg.rules.lotSize, px = price ?? c.view.ref(s), i = a * L.nSec + s;
  if (wanted < lot) return;
  let q = wanted;
  if (side === BUY) {
    const room = cfg.risk.maxPositionWeight * nav(a, c) - Math.max(0, L.position(a, s)) * px;
    q = Math.min(q, Math.floor(Math.max(0, room) / px / lot) * lot);
    if (q < lot) return;
    // A market order is reserved at its worst permissible price.
    const worst = price ?? Math.min(ex.bandHigh[s], ex.lastPrice[s] * (1 + cfg.rules.marketOrderCollarPct / 100));
    const cap = Math.floor(Math.max(0, ex.buyingPower(a) - 2) / (worst * (1 + cfg.rules.fees.buyRate)) / lot) * lot;
    if (cap < q && L.receivableCash[a] > 0) c.settlementBlocked(a, side, q, cap, px);
    q = Math.min(q, cap);
  } else {
    const cap = Math.floor(ex.sellable(a, s) / lot) * lot;
    if (cap < q && L.receivableShares[i] > 0) c.settlementBlocked(a, side, Math.min(q, cap + Math.floor(L.receivableShares[i] / lot) * lot), cap, px);
    q = Math.min(q, cap);
  }
  if (q >= lot) c.order(a, s, side, q, price, ttl);
}
const inBand = (p: number, s: number, c: Ctx) => Math.min(c.ex.bandHigh[s], Math.max(c.ex.bandLow[s], p));
const pick = (t: Traits, c: Ctx) => t.watch[c.rng.int(t.watch.length)];

const fundamentalist: Strategy = (a, t, c) => {
  const p = c.cfg.strategies.fundamentalist, s = pick(t, c), v = c.fundamentalSignal(a, s), m = c.view.ref(s);
  const gap = Math.log(v / m);
  if (Math.abs(gap) <= t.threshold) return;
  const side = gap > 0 ? BUY : SELL, tick = c.view.tick(s);
  const reservation = v * Math.exp(-side * t.threshold); // worst acceptable price
  const touch = side === BUY ? c.view.bestAsk(s) : c.view.bestBid(s);
  const cap = Number.isNaN(touch) ? m : touch + side * p.maxCrossTicks * tick;
  const raw = side === BUY ? Math.min(reservation, cap) : Math.max(reservation, cap);
  const strength = Math.min(3, Math.abs(gap) / t.threshold);
  trade(a, s, side, toLots(p.orderNavFraction * strength * nav(a, c), m, c), inBand(c.ex.roundTick(raw, side === BUY ? -1 : 1), s, c), c);
};

const momentum: Strategy = (a, t, c) => {
  const p = c.cfg.strategies.momentum, s = pick(t, c), z = c.view.trend(s, t.horizon) / (c.view.volBaseline(s) * Math.sqrt(HORIZONS[t.horizon][1]));
  if (Math.abs(z) <= t.threshold) return;
  const side = z > 0 ? BUY : SELL, r = c.view.rsi(s);
  if (side === BUY ? r > p.rsiCeiling : r < 100 - p.rsiCeiling) return;
  const touch = side === BUY ? c.view.bestAsk(s) : c.view.bestBid(s), base = Number.isNaN(touch) ? c.view.ref(s) : touch;
  const px = c.ex.roundTick(base + side * p.aggressivenessTicks * c.view.tick(s), side === BUY ? 1 : -1);
  trade(a, s, side, toLots(p.orderNavFraction * nav(a, c), base, c), inBand(px, s, c), c, 10);
};

const noise: Strategy = (a, t, c) => {
  const p = c.cfg.strategies.noise, s = pick(t, c), side: Side = c.rng.uniform() < c.view.noiseBuyShare() ? BUY : SELL, isMkt = c.rng.uniform() < p.marketOrderProb;
  const m = c.view.ref(s), off = c.rng.exponential(p.limitOffsetTicks) * c.view.tick(s), q = toLots(p.orderNavFraction * 2 * c.rng.uniform() * nav(a, c), m, c);
  trade(a, s, side, q, isMkt ? null : inBand(c.ex.roundTick(m - side * off, side === BUY ? -1 : 1), s, c), c);
};

/** Avellaneda-Stoikov-INSPIRED quotes in tick units with a rolling horizon. See docs for the departures from the paper. */
export function makerQuotes(midTicks: number, inventoryUnits: number, sigmaTicksPerSqrtMin: number, gamma: number, kappa: number, horizonMin: number) {
  const g = gamma * sigmaTicksPerSqrtMin ** 2 * horizonMin;
  return { reservation: midTicks - inventoryUnits * g, halfSpread: g / 2 + Math.log(1 + gamma / kappa) / gamma };
}
const maker = (volSensitive: boolean): Strategy => (a, t, c) => {
  const p = c.cfg.strategies.marketMaker, L = c.ledger, lot = c.cfg.rules.lotSize, w = t.watch;
  const s = w[c.rng.int(w.length)], K = c.cfg.maker;
  if (K && c.makerPaused(a)) { for (const o of [...c.ex.openOrders(a)]) c.cancel(o.id); return; }
  for (const o of c.ex.openOrders(a)) if (o.sec === s) c.cancel(o.id);
  let mult = p.spreadMultiplier;
  const vol = c.view.volPerMinute(s);
  if (volSensitive) {
    const v = c.cfg.strategies.volSensitiveMaker, ratio = vol / c.view.volBaseline(s);
    if (ratio > v.withdrawVolRatio) return;
    mult *= 1 + v.widenPerVolRatio * Math.max(0, ratio - 1);
  }
  const m = c.view.ref(s), tick = c.view.tick(s), size = Math.max(lot, Math.floor((p.quoteNavFraction * nav(a, c)) / m / lot) * lot);
  if (K && K.volatilityWidening > 0) mult *= Math.pow(Math.max(1, vol / c.view.volBaseline(s)), K.volatilityWidening);
  const inventory = (L.position(a, s) - t.targetInventory[s]) / size;
  const { reservation, halfSpread } = makerQuotes(m / tick, inventory, (vol * m) / tick, p.riskAversion, p.kappaPerTick, p.horizonMinutes);
  const adverse = K ? K.adverseSelectionWeight * Math.max(0, c.adverseTicks(a, s, m, L.position(a, s), tick)) : 0;
  const h = Math.max(p.minHalfSpreadTicks, halfSpread * mult) + adverse;
  let bid = c.ex.roundTick((reservation - h) * tick, -1), ask = c.ex.roundTick((reservation + h) * tick, 1);
  // Quotes are passive: never cross the prevailing touch.
  const bb = c.view.bestBid(s), ba = c.view.bestAsk(s);
  if (bid >= ba) bid = c.ex.roundTick(ba - tick, -1);
  if (ask <= bb) ask = c.ex.roundTick(bb + tick, 1);
  const limit = K && K.inventoryLimit > 0 ? K.inventoryLimit : Infinity;
  if (bid >= c.ex.bandLow[s] && inventory < limit) trade(a, s, BUY, size, Math.min(bid, c.ex.bandHigh[s]), c);
  if (ask <= c.ex.bandHigh[s] && inventory > -limit) trade(a, s, SELL, size, Math.max(ask, c.ex.bandLow[s]), c);
};

const liquidityConstrained: Strategy = (a, t, c) => {
  const p = c.cfg.strategies.liquidityConstrained, W = nav(a, c), need = p.targetCashRatio + p.needStd * c.rng.normal();
  const gap = c.ledger.cash[a] / W - need, size = Math.min(p.orderNavFraction, Math.abs(gap)) * W;
  if (Math.abs(gap) <= p.tolerance) return;
  if (gap < 0) { // raise cash urgently from the largest position
    let s = t.watch[0], best = -1;
    for (const k of t.watch) { const v = c.ledger.position(a, k) * c.view.ref(k); if (v > best) { best = v; s = k; } }
    trade(a, s, SELL, toLots(size, c.view.ref(s), c), null, c);
  } else { const s = pick(t, c), m = c.view.ref(s); trade(a, s, BUY, toLots(size, m, c), inBand(c.ex.roundTick(m, -1), s, c), c); }
};

/** Trade one child order toward target portfolio weights (weights sum to at most 1). */
function towardWeights(a: number, t: Traits, c: Ctx, weight: (s: number) => number, tolerance: number, child: number) {
  const W = nav(a, c), s = pick(t, c), m = c.view.ref(s), gap = weight(s) - (c.ledger.position(a, s) * m) / W;
  if (Math.abs(gap) <= tolerance) return;
  const side = gap > 0 ? BUY : SELL, touch = side === BUY ? c.view.bestAsk(s) : c.view.bestBid(s);
  trade(a, s, side, toLots(Math.min(Math.abs(gap), child) * W, m, c), inBand(Number.isNaN(touch) ? c.ex.roundTick(m, side === BUY ? -1 : 1) : touch, s, c), c, 10);
}
const institutional: Strategy = (a, t, c) => { // constant equal-weight mix at the initial equity share
  const p = c.cfg.strategies.institutional, e = 1 - c.cfg.wealth.cashRatio.institutional;
  towardWeights(a, t, c, () => e / t.watch.length, p.tolerance / t.watch.length, p.childNavFraction);
};
const passiveIndex: Strategy = (a, t, c) => {
  const p = c.cfg.strategies.passiveIndex;
  let tot = 0; for (const s of t.watch) tot += c.view.capWeight(s);
  towardWeights(a, t, c, (s) => (p.targetExposure * c.view.capWeight(s)) / tot, p.tolerance / t.watch.length, p.childNavFraction);
};
const riskTarget: Strategy = (a, t, c) => { // average-variance scaling: conservative (assumes correlation 1)
  const p = c.cfg.strategies.riskTarget; let v = 0;
  for (const s of t.watch) v += c.view.volPerMinute(s) / t.watch.length;
  const annual = v * Math.sqrt(c.tradingMinutesPerDay * 250), exposure = Math.min(p.maxExposure, p.annualVolTarget / annual);
  towardWeights(a, t, c, () => exposure / t.watch.length, p.tolerance / t.watch.length, p.childNavFraction);
};

/** Momentum EMA horizon pairs in minutes: [fast, slow]. */
export const HORIZONS: readonly [number, number][] = [[5, 20], [15, 60], [30, 120], [60, 240]];
export const STRATEGIES: Record<AgentType, Strategy> = { fundamentalist, momentum, noise, marketMaker: maker(false), volSensitiveMaker: maker(true), liquidityConstrained, institutional, riskTarget, passiveIndex };
