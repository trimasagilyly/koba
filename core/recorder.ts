/** Streaming measurement. Memory is bounded by days and 5-minute bars, never by events. Definitions: metricDefs.ts. */
import type { Order, Side } from "./book.ts";
import type { MarketClock } from "./clock.ts";
import { AGENT_TYPES, type SimConfig } from "./config.ts";
import type { CancelReason, Exchange, RejectReason, Trade } from "./exchange.ts";
import type { Ledger } from "./ledger.ts";
import * as st from "./stats.ts";

export type Metrics = Record<string, number | null>;
export interface SecurityResult { symbol: string; metrics: Metrics }
export interface GroupResult {
  type: string; agents: number; wealthStart: number; wealthEnd: number; wealthShareStart: number; wealthShareEnd: number;
  pnl: number; tradingPnl: number; tradingReturnBps: number; fees: number; realizedPnl: number; unrealizedPnl: number;
  volume: number; fillRate: number | null; shortfallBps: number | null; insolvent: number; giniEnd: number | null;
}
export interface DistributionResult { groups: GroupResult[]; lorenzStart: [number, number][]; lorenzEnd: [number, number][]; navEndQuantiles: { p: number; nav: number }[] }

const fin = (x: number): number | null => (Number.isFinite(x) ? x : null);
const DEPTH_LEVELS = 5;

class SecAcc {
  steps = 0; quoted = 0; spreadBps = 0; spreadTicks = 0; depth = 0; imb = 0; misp2 = 0; misp = 0;
  effN = 0; effBps = 0; impN = 0; impBps = 0; rlzBps = 0; volume = 0; value = 0; trades = 0;
  bars: number[] = []; daily: number[] = []; dayStartBar: number[] = []; barSigned: number[] = []; signed = 0;
  minuteSpread: number[] = [];
  o = NaN; h = -Infinity; l = Infinity; dayVol = 0;
}

export class Recorder {
  halts = 0; readonly stepVolume: Float64Array;
  private readonly cfg: SimConfig; private readonly clock: MarketClock; private readonly type: Uint8Array;
  private ex!: Exchange; private ledger!: Ledger; private readonly acc: SecAcc[]; private readonly barSteps: number; private readonly minSteps: number;
  private submitted = 0; private submittedQty = 0; private filledQty = 0; private filledOrders = 0; private latencySteps = 0; private readonly cancels: Record<CancelReason, number> = { USER: 0, EXPIRED: 0, END_OF_DAY: 0, SELF_TRADE: 0, MARKET_REMAINDER: 0, LIQUIDITY_SHOCK: 0 };
  private cancelledQty = 0; private readonly rejects = new Map<RejectReason, number>();
  private isValue = 0; private isCost = 0; private mktValue = 0; private mktCost = 0; private readonly g: { sub: number; fill: number; val: number; isV: number; isC: number }[];
  private readonly blockedValue = [0, 0]; private wantedBlockedEvents = 0;
  private pendingImpact: { sec: number; dir: number; p: number; mid: number; v: number; due: number }[] = []; private readonly impactSteps: number;
  private initialNav: Float64Array = new Float64Array(0); private readonly indexBars: number[] = []; private readonly indexDaily: number[] = [1000]; private readonly indexDayStart: number[] = [];
  private readonly dailyRows: { date: string; symbol: string; open: number; high: number; low: number; close: number; volume: number; traded: boolean }[] = [];

  constructor(cfg: SimConfig, clock: MarketClock, type: Uint8Array) {
    this.cfg = cfg; this.clock = clock; this.type = type; this.acc = cfg.universe.securities.map(() => new SecAcc());
    this.stepVolume = new Float64Array(this.acc.length); this.minSteps = Math.max(1, Math.round(60 / cfg.stepSeconds)); this.barSteps = Math.max(1, Math.round(300 / cfg.stepSeconds)); this.impactSteps = this.barSteps;
    this.g = AGENT_TYPES.map(() => ({ sub: 0, fill: 0, val: 0, isV: 0, isC: 0 }));
  }
  attach(ex: Exchange, ledger: Ledger) { this.ex = ex; this.ledger = ledger; }
  start(nav: Float64Array) { this.initialNav = nav; this.initialPositions = { cash: Float64Array.from(this.ledger.cash), shares: Float64Array.from(this.ledger.shares) }; }

  onSubmit(o: Order) { this.submitted++; this.submittedQty += o.qty; this.g[this.type[o.agent]].sub += o.qty; this.live.set(o.id, o); }
  /** Orders that may still trade, by id. */
  private readonly live = new Map<number, Order>();
  onReject(r: RejectReason) { this.rejects.set(r, (this.rejects.get(r) ?? 0) + 1); }
  onCancel(o: Order, q: number, r: CancelReason) { this.cancels[r]++; this.cancelledQty += q; if (!o.live) this.live.delete(o.id); }
  onBlocked(_type: number, side: Side, wanted: number, got: number, price: number) { this.wantedBlockedEvents++; this.blockedValue[side > 0 ? 0 : 1] += (wanted - got) * price; }
  onTrade(t: Trade) {
    const c = this.acc[t.sec], v = t.qty * t.price;
    c.volume += t.qty; c.value += v; c.trades++; c.dayVol += t.qty; this.stepVolume[t.sec] += t.qty;
    if (Number.isNaN(c.o)) c.o = t.price; c.h = Math.max(c.h, t.price); c.l = Math.min(c.l, t.price);
    c.signed += t.aggressor * v;
    this.filledQty += 2 * t.qty;
    const mid = t.aggressor ? this.live.get(t.aggressor > 0 ? t.buyOrder : t.sellOrder)!.arrivalMid : NaN;
    for (const [id, agent, side] of [[t.buyOrder, t.buyer, 1], [t.sellOrder, t.seller, -1]] as const) {
      const o = this.live.get(id)!, g = this.g[this.type[agent]];
      g.fill += t.qty; g.val += v;
      if (o.qty === o.remaining + t.qty) { this.filledOrders++; this.latencySteps += t.step - o.step; }
      if (o.arrivalMid > 0) { const cost = side * (t.price - o.arrivalMid) * t.qty, base = o.arrivalMid * t.qty; this.isCost += cost; this.isValue += base; g.isC += cost; g.isV += base; if (o.market) { this.mktCost += cost; this.mktValue += base; } }
      if (!o.live) this.live.delete(id);
    }
    if (t.aggressor) {
      if (mid > 0) { c.effN += v; c.effBps += v * ((2 * t.aggressor * (t.price - mid)) / mid) * 1e4; this.pendingImpact.push({ sec: t.sec, dir: t.aggressor, p: t.price, mid, v, due: t.step + this.impactSteps }); }
    }
  }
  onStep(step: number, _day: number, session: "auction" | "continuous", fundamental: Float64Array, index: number) {
    const sod = this.clock.sod(step), ex = this.ex;
    if (sod === 0) { this.pendingImpact = []; for (const c of this.acc) c.dayStartBar.push(c.bars.length); this.indexDayStart.push(this.indexBars.length); }
    if (session === "continuous") {
      let k = 0;
      while (k < this.pendingImpact.length && this.pendingImpact[k].due <= step) {
        const e = this.pendingImpact[k++], m = ex.books[e.sec].mid(); if (Number.isNaN(m)) continue;
        const c = this.acc[e.sec]; c.impN += e.v; c.impBps += e.v * ((2 * e.dir * (m - e.mid)) / e.mid) * 1e4; c.rlzBps += e.v * ((2 * e.dir * (e.p - m)) / e.mid) * 1e4;
      }
      if (k) this.pendingImpact.splice(0, k);
    }
    for (let s = 0; s < this.acc.length; s++) {
      const c = this.acc[s], b = ex.books[s], m = b.mid();
      if (session === "continuous") {
        c.steps++;
        if (!Number.isNaN(m)) {
          const bid = b.bids.bestPrice(), ask = b.asks.bestPrice(), rel = ((ask - bid) / m) * 1e4, db = b.bids.depth(DEPTH_LEVELS), da = b.asks.depth(DEPTH_LEVELS), e = Math.log(m / fundamental[s]);
          c.quoted++; c.spreadBps += rel; c.spreadTicks += ask - bid; c.depth += (db + da) * m; c.imb += Math.abs(db - da) / (db + da); c.misp2 += e * e; c.misp += e;
          if (sod % this.minSteps === 0) c.minuteSpread.push(rel);
        }
        if (sod % this.barSteps === 0) { c.bars.push(Number.isNaN(m) ? ex.lastPrice[s] : m); c.barSigned.push(c.signed); c.signed = 0; }
      }
    }
    if (session === "continuous" && sod % this.barSteps === 0) this.indexBars.push(index);
  }
  /** Called by the simulation before each step's trades accumulate. */
  resetStep() { this.stepVolume.fill(0); }
  onDayClose(day: number) {
    this.acc.forEach((c, s) => {
      const close = this.ex.lastPrice[s], traded = c.dayVol > 0;
      this.dailyRows.push({ date: this.clock.dates[day], symbol: this.cfg.universe.securities[s].symbol, open: traded ? c.o : close, high: traded ? c.h : close, low: traded ? c.l : close, close, volume: c.dayVol, traded });
      c.daily.push(close); c.o = NaN; c.h = -Infinity; c.l = Infinity; c.dayVol = 0;
    });
    let v = 0, w = 0; this.cfg.universe.securities.forEach((x, s) => { v += x.sharesOutstanding * this.ex.lastPrice[s]; w += x.sharesOutstanding * x.initialPrice; });
    this.indexDaily.push((1000 * v) / w);
  }
  /** Within-day log returns over `k` bars; overnight moves are excluded. */
  private barReturns(bars: number[], starts: number[], k = 1) {
    const out: number[] = [];
    starts.forEach((a, d) => { const b = starts[d + 1] ?? bars.length; for (let i = a + k; i < b; i += k) out.push(Math.log(bars[i] / bars[i - k])); });
    return out;
  }
  /** Signed jump counting: falls and rises are separate; each event starts a refractory window. */
  static jumps(bars: number[], starts: number[], window: number, threshold: number) {
    let down = 0, up = 0, flash = 0;
    starts.forEach((a, d) => {
      const end = starts[d + 1] ?? bars.length;
      for (let i = a + 1; i < end; i++) {
        const w = bars.slice(Math.max(a, i - window), i), hi = Math.max(...w), lo = Math.min(...w);
        if (bars[i] <= hi * (1 - threshold)) {
          down++;
          const later = bars.slice(i, Math.min(end, i + 2 * window + 1)), bottom = Math.min(...later), after = later.slice(later.indexOf(bottom));
          if (Math.max(...after) >= bottom + 0.5 * (hi - bottom)) flash++;
          i += window;
        } else if (bars[i] >= lo * (1 + threshold)) { up++; i += window; }
      }
    });
    return { down, up, flash };
  }
  finish(initialPrices: number[]): { metrics: Metrics; perSecurity: SecurityResult[]; distribution: DistributionResult; daily: Recorder["dailyRows"] } {
    const marks = this.ex.lastPrice, L = this.ledger, N = this.type.length, days = Math.max(1, this.acc[0].daily.length), stepMin = this.cfg.stepSeconds / 60;
    const per = this.acc.map((c, s) => {
      const r5 = this.barReturns(c.bars, c.dayStartBar), r30 = this.barReturns(c.bars, c.dayStartBar, 6), j = Recorder.jumps(c.bars, c.dayStartBar, 6, 0.03);
      const v5 = r5.length > 1 ? r5.reduce((a, x) => a + x * x, 0) / r5.length : NaN, v30 = r30.length > 1 ? r30.reduce((a, x) => a + x * x, 0) / r30.length : NaN;
      const barsPerDay = c.bars.length / days, phi = st.acf(c.minuteSpread, 1);
      // Kyle lambda: OLS slope of 5-min log return (bps) on signed volume (billion VND)
      const x: number[] = [], y: number[] = [];
      c.dayStartBar.forEach((a, d) => { const b = c.dayStartBar[d + 1] ?? c.bars.length; for (let i = a + 1; i < b; i++) { x.push(c.barSigned[i] / 1e9); y.push(Math.log(c.bars[i] / c.bars[i - 1]) * 1e4); } });
      const mx = st.mean(x), my = st.mean(y); let sxy = 0, sxx = 0; for (let i = 0; i < x.length; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; }
      const metrics: Metrics = {
        quotedSpreadBps: fin(c.spreadBps / c.quoted), quotedSpreadVnd: fin(c.spreadTicks / c.quoted), effectiveSpreadBps: fin(c.effBps / c.effN), realizedSpreadBps: fin(c.rlzBps / c.impN), priceImpactBps: fin(c.impBps / c.impN), kyleLambda: fin(sxy / sxx),
        depthMn: fin(c.depth / c.quoted / 1e6), bookImbalance: fin(c.imb / c.quoted), twoSidedShare: fin(c.quoted / c.steps), spreadHalfLifeMin: phi > 0 && phi < 1 ? Math.log(0.5) / Math.log(phi) : null,
        volumeShares: c.volume, valueBn: c.value / 1e9, trades: c.trades, turnoverDaily: c.volume / L.issuedShares(s) / days,
        realizedVolDaily: fin(Math.sqrt(v5 * barsPerDay)), pricingErrorBps: fin(Math.sqrt(c.misp2 / c.quoted) * 1e4), pricingBiasBps: fin((c.misp / c.quoted) * 1e4),
        varianceRatio30: fin(v30 / (6 * v5)), returnAcf1: fin(st.acf(r5, 1)), absReturnAcf1: fin(st.acf(r5.map(Math.abs), 1)), excessKurtosis5m: fin(st.excessKurtosis(r5)),
        downJumps: j.down, upJumps: j.up, flashCrashes: j.flash, returnTotal: marks[s] / initialPrices[s] - 1,
      };
      return { symbol: this.cfg.universe.securities[s].symbol, metrics };
    });
    const avg = (k: string) => { const v = per.map((p) => p.metrics[k]).filter((x): x is number => x !== null); return fin(st.mean(v)); }, tot = (k: string) => per.reduce((a, p) => a + (p.metrics[k] ?? 0), 0);
    const nav = Float64Array.from({ length: N }, (_, a) => L.nav(a, marks)), idx5 = this.barReturns(this.indexBars, this.indexDayStart);
    const retMat = this.acc.map((c) => this.barReturns(c.bars, c.dayStartBar)), cors: number[] = [];
    for (let i = 0; i < retMat.length; i++) for (let j = i + 1; j < retMat.length; j++) { const c = st.correlation(retMat[i], retMat[j]); if (Number.isFinite(c)) cors.push(c); }
    // Trading P&L: final NAV minus the NAV the initial portfolio would have at the same final prices.
    const hold = Float64Array.from({ length: N }, () => 0), S = this.acc.length;
    const init = this.initialPositions!;
    for (let a = 0; a < N; a++) { hold[a] = init.cash[a]; for (let s = 0; s < S; s++) hold[a] += init.shares[a * S + s] * marks[s]; }
    const W0 = st.sum(this.initialNav), W1 = st.sum(nav), th0 = st.theil(this.initialNav, this.type), th = st.theil(nav, this.type);
    const groups: GroupResult[] = [];
    AGENT_TYPES.forEach((t, gi) => {
      const ids: number[] = []; for (let a = 0; a < N; a++) if (this.type[a] === gi) ids.push(a);
      if (!ids.length) return;
      const S0 = (f: (a: number) => number) => ids.reduce((x, a) => x + f(a), 0), w0 = S0((a) => this.initialNav[a]), w1 = S0((a) => nav[a]), tp = S0((a) => nav[a] - hold[a]), g = this.g[gi];
      groups.push({ type: t, agents: ids.length, wealthStart: w0, wealthEnd: w1, wealthShareStart: w0 / W0, wealthShareEnd: w1 / W1, pnl: w1 - w0, tradingPnl: tp, tradingReturnBps: (tp / w0) * 1e4, fees: S0((a) => L.feesPaid[a]), realizedPnl: S0((a) => L.realized[a]), unrealizedPnl: S0((a) => L.unrealized(a, marks)), volume: g.val, fillRate: fin(g.fill / g.sub), shortfallBps: fin((g.isC / g.isV) * 1e4), insolvent: ids.filter((a) => nav[a] <= 0).length, giniEnd: fin(st.gini(ids.map((a) => nav[a]))) });
    });
    const activeMinutes = days * this.clock.stepsPerDay * stepMin, rejected = [...this.rejects.values()].reduce((a, b) => a + b, 0);
    const metrics: Metrics = {
      ...Object.fromEntries(["quotedSpreadBps", "effectiveSpreadBps", "realizedSpreadBps", "priceImpactBps", "kyleLambda", "depthMn", "bookImbalance", "twoSidedShare", "spreadHalfLifeMin", "turnoverDaily", "realizedVolDaily", "pricingErrorBps", "varianceRatio30", "returnAcf1", "absReturnAcf1", "excessKurtosis5m"].map((k) => [k, avg(k)])),
      valueBn: tot("valueBn"), trades: tot("trades"), downJumps: tot("downJumps"), upJumps: tot("upJumps"), flashCrashes: tot("flashCrashes"), halts: this.halts,
      ordersSubmitted: this.submitted, ordersPerMinute: this.submitted / activeMinutes, fillRate: fin(this.filledQty / this.submittedQty), cancelRate: fin(this.cancels.USER / this.submitted), expiryRate: fin((this.cancels.EXPIRED + this.cancels.END_OF_DAY) / this.submitted), rejectRate: fin(rejected / (this.submitted + rejected)),
      meanFillLatencySec: fin((this.latencySteps / this.filledOrders) * this.cfg.stepSeconds), implementationShortfallBps: fin((this.isCost / this.isValue) * 1e4), marketOrderSlippageBps: fin((this.mktCost / this.mktValue) * 1e4),
      settlementBlockedValueBn: (this.blockedValue[0] + this.blockedValue[1]) / 1e9, settlementBlockedEvents: this.wantedBlockedEvents,
      indexReturn: this.indexDaily[this.indexDaily.length - 1] / 1000 - 1, indexMaxDrawdown: st.maxDrawdown(this.indexDaily), indexVar95_5m: fin(st.valueAtRisk(idx5, 0.95)), indexEs95_5m: fin(st.expectedShortfall(idx5, 0.95)), indexDownsideDev5m: fin(st.downsideDeviation(idx5)), crossCorrelation5m: fin(st.mean(cors)),
      giniStart: fin(st.gini(this.initialNav)), giniEnd: fin(st.gini(nav)), giniChange: fin(st.gini(nav) - st.gini(this.initialNav)), top1Share: st.topShare(nav, 0.01), top5Share: st.topShare(nav, 0.05), top10Share: st.topShare(nav, 0.1),
      theilTotal: th.total, theilBetween: th.between, theilWithin: th.within, theilBetweenChange: th.between - th0.between, insolventAgents: groups.reduce((a, g) => a + g.insolvent, 0), feesBn: L.feeAccount / 1e9,
      ...Object.fromEntries(groups.map((g) => [`tradingReturnBps.${g.type}`, g.tradingReturnBps])),
    };
    return { metrics, perSecurity: per, distribution: { groups, lorenzStart: st.lorenz(this.initialNav, 50), lorenzEnd: st.lorenz(nav, 50), navEndQuantiles: [0.01, 0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95, 0.99].map((p) => ({ p, nav: st.quantile(nav, p) })) }, daily: this.dailyRows };
  }
  private initialPositions: { cash: Float64Array; shares: Float64Array } | null = null;
}
