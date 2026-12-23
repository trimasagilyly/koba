/** The one authoritative simulation. Pure TypeScript: no React, no Node APIs, no wall clock, no Math.random. */
import { STRATEGIES, HORIZONS, type Ctx, type MarketView, type Traits } from "./agents.ts";
import { BUY, SELL, type Order, type Side } from "./book.ts";
import { MarketClock } from "./clock.ts";
import { AGENT_TYPES, configHash, tickSizeAt, validateConfig, withOverrides, type SimConfig } from "./config.ts";
import { Dynamics, isMaker, type DynamicsState } from "./dynamics.ts";
import { Exchange, REJECT_REASONS, type CancelReason, type RejectReason, type Trade } from "./exchange.ts";
import { EventDigest, hashObject } from "./hash.ts";
import { Ledger, type LedgerState } from "./ledger.ts";
import { Recorder, type Diagnostics, type DistributionResult, type Metrics, type SecurityResult } from "./recorder.ts";
import { Rng, STREAM } from "./rng.ts";
import { rsiFrom } from "./stats.ts";
import { parseTime } from "./clock.ts";
import { ENGINE_VERSION, RESULT_SCHEMA } from "./version.ts";

/** An external input to the exchange. The ordered list of commands fully determines all trades. */
export type Command =
  | { t: number; k: "order"; a: number; s: number; side: Side; q: number; p: number | null; ttl: number }
  | { t: number; k: "cancel"; id: number };
export type SimEvent =
  | { k: "submit"; t: number; id: number; a: number; s: number; side: Side; q: number; p: number; mkt: boolean }
  | { k: "trade"; t: number; s: number; p: number; q: number; b: number; se: number; bo: number; so: number; agg: number }
  | { k: "cancel"; t: number; id: number; q: number; r: CancelReason }
  | { k: "reject"; t: number; a: number; s: number; side: Side; q: number; r: RejectReason }
  | { k: "settle"; t: number; n: number }
  | { k: "halt"; t: number; s: number; until: number };
export interface RunOptions {
  onEvent?: (e: SimEvent) => void; onCommand?: (c: Command) => void;
  /** Replace agent decisions with a recorded command stream. */
  replay?: Command[];
  /** Keep per-step series (for charts); does not affect the simulation. */
  series?: boolean;
}
export interface SecuritySeries { mid: number[]; last: number[]; fundamental: number[]; bid: number[]; ask: number[]; volume: number[] }
export interface RunResult {
  schema: typeof RESULT_SCHEMA; engineVersion: string; configHash: string; seed: number;
  steps: number; stepsPerDay: number; tradingDays: number; firstDate: string; lastDate: string;
  metrics: Metrics; perSecurity: SecurityResult[];
  distribution: DistributionResult;
  daily: { date: string; symbol: string; open: number; high: number; low: number; close: number; volume: number; traded: boolean }[];
  index: { t: string; value: number }[];
  /** Only with `diagnostics: true`. */ diagnostics?: Diagnostics;
  eventDigest: string; events: number; accountingViolations: string[];
}

const CANCEL_CODE: Record<CancelReason, number> = { USER: 1, EXPIRED: 2, END_OF_DAY: 3, SELF_TRADE: 4, MARKET_REMAINDER: 5, LIQUIDITY_SHOCK: 6 };

/** Split an integer total in proportion to weights; parts always sum to the total exactly. */
export function apportion(total: number, weights: ArrayLike<number>): number[] {
  let w = 0; for (let i = 0; i < weights.length; i++) w += weights[i];
  const out = Array.from({ length: weights.length }, (_, i) => Math.floor((total * weights[i]) / w));
  let rest = total - out.reduce((a, b) => a + b, 0);
  for (let i = 0; rest !== 0; i = (i + 1) % out.length) { const d = Math.sign(rest) * Math.ceil(Math.abs(rest) / out.length); if (out[i] + d >= 0) { out[i] += d; rest -= d; } }
  return out;
}

export class Simulation {
  readonly cfg: SimConfig; readonly clock: MarketClock; readonly ledger: Ledger; readonly ex: Exchange; readonly rec: Recorder;
  readonly nAgents: number; readonly nSec: number; readonly agentType: Uint8Array;
  readonly fundamental: Float64Array; readonly traits: Traits[] = [];
  step = 0;
  readonly series: SecuritySeries[] | null; readonly indexSeries: { t: string; value: number }[] = [];
  private readonly opts: RunOptions; private readonly digest = new EventDigest(); private readonly rng = new Rng(); private readonly violations: string[] = [];
  private readonly spm: number; private readonly fHist: Float64Array[]; private readonly delaySteps: number;
  private readonly ema: Float64Array[]; private readonly emaK: number[]; private readonly ewVar: Float64Array; private readonly gain: Float64Array; private readonly loss: Float64Array; private readonly prevRef: Float64Array;
  private readonly kVol: number; private readonly kRsi: number;
  private readonly haltUntil: Int32Array; private readonly refHist: Float64Array[]; private readonly haltWindow: number; private breakerDay = -1; private indexPrevClose: number;
  private readonly indexWeight: Float64Array; private readonly initialPrices: number[]; private readonly shocksAt = new Map<number, SimConfig["shocks"]>();
  /** Optional day-to-day mechanisms. */ readonly dyn: Dynamics; private readonly z: Float64Array; private readonly otherTraits: Traits[] = [];
  /** First step and day of the observation window (0 without warm-up). */ readonly startStep: number = 0; readonly startDay: number = 0; private readonly basePrices: number[];
  private readonly order: Int32Array; private readonly actP: Float64Array; private readonly ctx: Ctx; private replayPos = 0;
  readonly initialNav: Float64Array;

  /** @param from state to continue from; computed from `cfg.warmup` when that is set and no state is given. */
  constructor(cfg: SimConfig, opts: RunOptions = {}, from?: SimState) {
    const errors = validateConfig(cfg);
    if (errors.length) throw new Error(`Invalid configuration:\n- ${errors.join("\n- ")}`);
    if (!from && cfg.warmup) from = warmState(cfg);
    this.cfg = cfg; this.opts = opts; this.startDay = from?.day ?? 0; this.clock = new MarketClock(from ? { ...cfg, calendar: { ...cfg.calendar, tradingDays: from.day + cfg.calendar.tradingDays } } : cfg);
    const secs = cfg.universe.securities, S = (this.nSec = secs.length);
    const types: number[] = [];
    AGENT_TYPES.forEach((t, i) => { for (let k = 0; k < cfg.population[t]; k++) types.push(i); });
    this.agentType = Uint8Array.from(types); const N = (this.nAgents = types.length);
    this.initialPrices = secs.map((s) => s.initialPrice);
    this.ledger = new Ledger(N, S);
    this.rec = new Recorder(cfg, this.clock, this.agentType);
    const D = this.digest, ev = opts.onEvent;
    this.ex = new Exchange(cfg.rules, this.ledger, this.initialPrices, {
      submit: (o) => { D.add(1); D.add(o.agent); D.add(o.sec * 2 + (o.side > 0 ? 1 : 0)); D.add(o.price); D.add(o.qty); D.count++; this.rec.onSubmit(o); ev?.({ k: "submit", t: this.step, id: o.id, a: o.agent, s: o.sec, side: o.side, q: o.qty, p: o.price, mkt: o.market }); },
      trade: (t) => { D.add(2); D.add(t.buyOrder); D.add(t.sellOrder); D.add(t.price); D.add(t.qty); D.count++; this.onTrade(t); },
      cancel: (o, q, r) => { D.add(3); D.add(o.id); D.add(q); D.add(CANCEL_CODE[r]); D.count++; this.rec.onCancel(o, q, r); ev?.({ k: "cancel", t: this.step, id: o.id, q, r }); },
      reject: (a, s, side, q, r) => { D.add(4); D.add(a); D.add(q); D.add(REJECT_REASONS.indexOf(r)); D.count++; this.rec.onReject(r); ev?.({ k: "reject", t: this.step, a, s, side, q, r }); },
    });
    this.rec.attach(this.ex, this.ledger);
    this.spm = 60 / cfg.stepSeconds;
    this.fundamental = Float64Array.from(this.initialPrices);
    this.delaySteps = Math.round(cfg.strategies.fundamentalist.infoDelayMinutes * this.spm);
    this.fHist = Array.from({ length: this.delaySteps + 1 }, () => Float64Array.from(this.initialPrices));
    // Market-data state. Volatility is seeded from the configured daily volatility, never from an invented price history.
    this.emaK = HORIZONS.flat().map((m) => 2 / (m * this.spm + 1));
    this.ema = this.emaK.map(() => Float64Array.from(this.initialPrices, Math.log));
    this.ewVar = Float64Array.from({ length: S }, (_, s) => this.baseStepVar(s));
    this.gain = new Float64Array(S); this.loss = new Float64Array(S); this.prevRef = Float64Array.from(this.initialPrices);
    this.kVol = 1 - Math.pow(0.5, 1 / (60 * this.spm)); this.kRsi = 1 / (30 * this.spm);
    this.haltUntil = new Int32Array(S).fill(-1); this.haltWindow = Math.max(1, Math.round(cfg.rules.volatilityHalt.windowMinutes * this.spm));
    this.refHist = Array.from({ length: this.haltWindow }, () => Float64Array.from(this.initialPrices));
    const cap0 = secs.reduce((t, s) => t + s.initialPrice * s.sharesOutstanding, 0);
    this.indexWeight = Float64Array.from(secs, (s) => (1000 * s.sharesOutstanding) / cap0); this.indexPrevClose = 1000;
    for (const k of cfg.shocks) {
      const at = Array.from(this.clock.secOfDay).findIndex((x) => x >= parseTime(k.time));
      const st = (this.startDay + k.day) * this.clock.stepsPerDay + (at < 0 ? this.clock.stepsPerDay - 1 : at);
      this.shocksAt.set(st, [...(this.shocksAt.get(st) ?? []), k]);
    }
    this.order = new Int32Array(N);
    this.actP = Float64Array.from(types, (t) => 1 - Math.exp(-cfg.participation[AGENT_TYPES[t]] / this.spm));
    this.dyn = new Dynamics(cfg, this.agentType); this.z = new Float64Array(S);
    if (cfg.rules.fees.makerRate !== undefined) this.ex.makerFee = this.agentType.map((t) => Number(isMaker(t)));
    this.endow();
    if (from) {
      this.restore(from); this.step = this.startStep = from.day * this.clock.stepsPerDay; this.basePrices = [...from.lastPrice];
      const cap = secs.reduce((t, s, i) => t + from.lastPrice[i] * s.sharesOutstanding, 0);
      secs.forEach((s, i) => { this.indexWeight[i] = (1000 * s.sharesOutstanding) / cap; });
    } else { this.ledger.seal(this.initialPrices); this.basePrices = this.initialPrices; }
    if (cfg.switching) {
      const { momentum: mo, fundamentalist: fu } = cfg.strategies, ratio = mo.thresholdMean / fu.thresholdMean;
      this.traits.forEach((t, a) => { const y = AGENT_TYPES[this.agentType[a]]; this.otherTraits.push(y === "momentum" ? { ...t, threshold: t.threshold / ratio } : y === "fundamentalist" ? { ...t, threshold: t.threshold * ratio } : t); });
    }
    if (cfg.attention || cfg.switching) this.refreshActivity();
    this.initialNav = Float64Array.from({ length: N }, (_, a) => this.ledger.nav(a, this.basePrices));
    if (!from || !from.dynamics.startNav.length) this.dyn.start((a) => this.ledger.nav(a, this.ex.lastPrice), this.ex.lastPrice);
    this.rec.start(this.initialNav, this.basePrices);
    this.series = opts.series ? secs.map(() => ({ mid: [], last: [], fundamental: [], bid: [], ask: [], volume: [] })) : null;
    this.ctx = this.makeCtx();
  }
  private baseStepVar(s: number) { return (this.cfg.universe.securities[s].dailyVol ** 2 * (1 - this.cfg.fundamental.overnightVarianceShare)) / this.clock.stepsPerDay; }
  private refreshActivity() { for (let a = 0; a < this.nAgents; a++) { const t = this.dyn.mode[a]; this.actP[a] = 1 - Math.exp((-this.cfg.participation[AGENT_TYPES[t]] * (isMaker(t) ? 1 : this.dyn.activity)) / this.spm); } }
  /** Complete state between two trading days. All orders expire at the close, so books are empty by construction. */
  snapshot(): SimState {
    if (this.clock.sod(this.step) !== 0 || this.ex.openCount) throw new Error("snapshots are only possible between trading days");
    return {
      schema: "polisim.state/1", day: this.clock.day(this.step), seed: this.cfg.seed, stepsPerDay: this.clock.stepsPerDay, agentTypes: [...this.agentType], nextOrderId: this.ex.nextOrderId, lastPrice: [...this.ex.lastPrice], referencePrice: [...this.ex.referencePrice], fundamental: [...this.fundamental],
      fHist: this.fHist.map((x) => [...x]), ema: this.ema.map((x) => [...x]), ewVar: [...this.ewVar], gain: [...this.gain], loss: [...this.loss], prevRef: [...this.prevRef], refHist: this.refHist.map((x) => [...x]), ledger: this.ledger.snapshot(), dynamics: this.dyn.snapshot(),
    };
  }
  private restore(x: SimState) {
    const same = x.schema === "polisim.state/1" && x.seed === this.cfg.seed && x.stepsPerDay === this.clock.stepsPerDay && x.agentTypes.length === this.nAgents && x.agentTypes.every((t, a) => t === this.agentType[a]) && x.lastPrice.length === this.nSec && x.fHist.length === this.fHist.length && x.refHist.length === this.refHist.length;
    if (!same) throw new Error("state does not fit this configuration: seed, population, securities, sessions and delays must match");
    this.ex.nextOrderId = x.nextOrderId; this.ex.lastPrice.set(x.lastPrice);
    for (let s = 0; s < this.nSec; s++) this.ex.setReference(s, x.referencePrice[s]);
    this.fundamental.set(x.fundamental); x.fHist.forEach((v, i) => this.fHist[i].set(v)); x.ema.forEach((v, i) => this.ema[i].set(v)); x.refHist.forEach((v, i) => this.refHist[i].set(v));
    this.ewVar.set(x.ewVar); this.gain.set(x.gain); this.loss.set(x.loss); this.prevRef.set(x.prevRef); this.ledger.restore(x.ledger, x.lastPrice); this.dyn.restore(x.dynamics);
  }
  private onTrade(t: Trade) {
    this.rec.onTrade(t);
    this.opts.onEvent?.({ k: "trade", t: t.step, s: t.sec, p: t.price, q: t.qty, b: t.buyer, se: t.seller, bo: t.buyOrder, so: t.sellOrder, agg: t.aggressor });
  }

  /** Wealth endowment. Aggregate wealth equals cfg.wealth.total to the last VND: lot-rounding remainders stay as cash. */
  private endow() {
    const { cfg, nSec: S, nAgents: N } = this, W = cfg.wealth, secs = cfg.universe.securities, lot = cfg.rules.lotSize;
    const g = this.rng;
    const groups = AGENT_TYPES.map((t) => (cfg.population[t] ? (W.mode === "groupShares" ? W.groupShares[t] : cfg.population[t]) : 0));
    const groupTotal = apportion(W.total, groups), wealth = new Float64Array(N);
    let start = 0;
    AGENT_TYPES.forEach((t, gi) => {
      const n = cfg.population[t]; if (!n) return;
      const w = Array.from({ length: n }, (_, k) => Math.exp(W.dispersion[t] * g.key(cfg.seed, STREAM.WEALTH, gi, k).normal()));
      apportion(groupTotal[gi], w).forEach((x, k) => { wealth[start + k] = x; });
      start += n;
    });
    const f = cfg.strategies.fundamentalist, all = Int32Array.from({ length: S }, (_, i) => i);
    for (let a = 0; a < N; a++) {
      const type = AGENT_TYPES[this.agentType[a]];
      g.key(cfg.seed, STREAM.TRAITS, a);
      const full = type === "institutional" || type === "passiveIndex" || type === "riskTarget";
      const watch = full ? all : g.shuffle(Int32Array.from(all), S).slice(0, Math.min(S, cfg.risk.watchlistSize));
      const mean = type === "momentum" ? cfg.strategies.momentum.thresholdMean : f.thresholdMean;
      this.traits.push({ bias: f.signalStd * g.normal(), threshold: mean * (0.5 + g.uniform()), horizon: g.int(HORIZONS.length), watch, targetInventory: new Float64Array(S) });
      const equity = wealth[a] * (1 - W.cashRatio[type]);
      let capSum = 0; for (const s of watch) capSum += secs[s].initialPrice * secs[s].sharesOutstanding;
      let spent = 0;
      for (const s of watch) {
        const share = type === "passiveIndex" ? (secs[s].initialPrice * secs[s].sharesOutstanding) / capSum : 1 / watch.length;
        const q = Math.floor((equity * share) / secs[s].initialPrice / lot) * lot;
        this.ledger.shares[a * S + s] = q; this.traits[a].targetInventory[s] = q; spent += q * secs[s].initialPrice;
      }
      this.ledger.cash[a] = wealth[a] - spent;
    }
  }

  private ref(s: number) { const m = this.ex.books[s].mid(); return Number.isNaN(m) ? this.ex.lastPrice[s] : m; }
  private makeCtx(): Ctx {
    const { ex, cfg } = this, spm = this.spm;
    const view: MarketView = {
      ref: (s) => this.ref(s), bestBid: (s) => ex.books[s].bids.bestPrice(), bestAsk: (s) => ex.books[s].asks.bestPrice(),
      tick: (s) => tickSizeAt(cfg.rules.tickSchedule, ex.lastPrice[s]),
      volPerMinute: (s) => Math.sqrt(this.ewVar[s] * spm), volBaseline: (s) => Math.sqrt(this.baseStepVar(s) * spm) || 1e-6,
      trend: (s, h) => this.ema[2 * h][s] - this.ema[2 * h + 1][s], rsi: (s) => rsiFrom(this.gain[s], this.loss[s]),
      capWeight: (s) => this.indexWeight[s] * ex.lastPrice[s], noiseBuyShare: () => (1 + this.dyn.flow) / 2,
    };
    return {
      cfg, ex, ledger: this.ledger, view, rng: new Rng(), stepsPerMinute: spm, tradingMinutesPerDay: (this.clock.stepsPerDay * cfg.stepSeconds) / 60,
      fundamentalSignal: (a, s) => this.fHist[(this.step + 1) % this.fHist.length][s] * Math.exp(this.traits[a].bias),
      order: (a, s, side, qty, price, ttlMin) => this.exec({ t: this.step, k: "order", a, s, side, q: qty, p: price, ttl: Math.max(1, Math.round((ttlMin ?? cfg.rules.orderTtlMinutes) * spm)) }),
      cancel: (id) => this.exec({ t: this.step, k: "cancel", id }),
      makerPaused: (a) => this.dyn.pausedUntil[a] > this.ex.day, adverseTicks: (a, s, m, q, t) => this.dyn.observeFills(a, s, m, q, t),
      settlementBlocked: (a, side, wanted, got, price) => this.rec.onBlocked(this.agentType[a], side, wanted, got, price),
    };
  }
  private exec(c: Command) {
    this.opts.onCommand?.(c);
    if (c.k === "cancel") this.ex.cancel(c.id); else this.ex.submit(c.a, c.s, c.side, c.q, c.p, c.ttl);
  }

  get done() { return this.step >= this.clock.totalSteps; }
  get indexLevel() { let v = 0; for (let s = 0; s < this.nSec; s++) v += this.indexWeight[s] * this.ex.lastPrice[s]; return v; }

  /** Advance one simulated time step. */
  advance() {
    if (this.done) return;
    const { ex, clock, nSec: S } = this, day = clock.day(this.step), sod = clock.sod(this.step), sess = clock.sessions[clock.sessionIdx[sod]];
    ex.step = this.step; ex.day = day; ex.mode = sess.type; this.rec.resetStep();
    if (sod === 0) this.openDay(day);
    const settled = this.ledger.settle(day, clock.secOfDay[sod]);
    if (settled) { this.digest.add(5); this.digest.add(settled); this.opts.onEvent?.({ k: "settle", t: this.step, n: settled }); }
    this.moveFundamentals(sod === 0 && day > 0);
    for (const k of this.shocksAt.get(this.step) ?? []) this.shock(k);
    for (let s = 0; s < S; s++) if (ex.halted[s] && this.haltUntil[s] <= this.step) ex.halted[s] = 0;
    ex.expire();
    if (this.opts.replay) {
      const r = this.opts.replay;
      while (this.replayPos < r.length && r[this.replayPos].t === this.step) this.exec(r[this.replayPos++]);
    } else this.actAgents();
    if (sess.type === "auction" && clock.lastOfSession[sod]) for (let s = 0; s < S; s++) ex.uncross(s);
    this.updateMarketData();
    if (sess.type === "continuous") this.checkHalts(day);
    this.rec.onStep(this.step, day, sess.type, this.fundamental, this.indexLevel);
    if (this.series) this.pushSeries();
    if (sod % Math.max(1, Math.round(5 * this.spm)) === 0 || sod === clock.stepsPerDay - 1) this.indexSeries.push({ t: clock.timestamp(this.step), value: this.indexLevel });
    if (sod === clock.stepsPerDay - 1) this.closeDay(day);
    this.step++;
  }
  private openDay(day: number) {
    this.ex.halted.fill(0); this.haltUntil.fill(-1);
    if (day > 0) {
      const { shortSelling: sh, leverage: lv } = this.cfg.rules;
      for (let s = 0; s < this.nSec; s++) this.ex.setReference(s, this.ex.lastPrice[s]);
      if (lv.maxLeverage > 1 || sh.enabled) for (let a = 0; a < this.nAgents; a++) {
        let c = Math.floor((Math.max(0, -this.ledger.cash[a]) * lv.marginRateAnnual) / 250);
        for (let s = 0; s < this.nSec; s++) c += Math.floor((this.ledger.borrowed[a * this.nSec + s] * this.ex.lastPrice[s] * sh.borrowRateAnnual) / 250);
        if (c > 0) this.ledger.charge(a, c);
      }
    }
    this.indexPrevClose = this.indexLevel; this.dyn.openDay(day);
  }
  private closeDay(day: number) {
    this.ex.cancelAll("END_OF_DAY"); this.ex.mode = "closed";
    this.rec.onDayClose(day, this.dyn);
    const { attention, switching, maker, fundamental } = this.cfg;
    if (fundamental.volatility) { let q = 0; for (let s = 0; s < this.nSec; s++) q += this.z[s] ** 2 / this.nSec; this.dyn.addInnovations(q); this.z.fill(0); }
    if (attention || switching || maker) {
      let v = 0; for (let s = 0; s < this.nSec; s++) v += this.indexWeight[s] * this.fundamental[s];
      this.dyn.closeDay(day, Math.log(this.indexLevel / this.indexPrevClose), Math.log(this.indexLevel / v), (a) => this.ledger.nav(a, this.ex.lastPrice), this.ex.lastPrice, (a, s) => this.traits[a].targetInventory[s]);
      if (attention || switching) this.refreshActivity();
    }
    const bad = this.ledger.audit(this.cfg.rules.leverage.maxLeverage > 1 || this.cfg.rules.shortSelling.enabled);
    if (bad.length) this.violations.push(...bad.slice(0, 5).map((b) => `day ${day}: ${b}`));
  }
  private moveFundamentals(overnight: boolean) {
    const F = this.cfg.fundamental, g = this.rng.key(this.cfg.seed, STREAM.FUNDAMENTAL, this.step), secs = this.cfg.universe.securities;
    const h = F.volatility ? Math.sqrt(this.dyn.varMultiple) : 1, mkt = g.normal(), mktN = g.normal(), pj = F.jumpsPerDay / this.clock.stepsPerDay;
    for (let s = 0; s < this.nSec; s++) {
      const { dailyVol: v, marketCorr: r } = secs[s], q = Math.sqrt(1 - r * r);
      let d = h * Math.sqrt(this.baseStepVar(s)) * (r * mkt + q * g.normal());
      const e = g.normal(), u = g.uniform(), j = g.normal();
      if (overnight) d += h * v * Math.sqrt(F.overnightVarianceShare) * (r * mktN + q * e);
      if (F.volatility && v > 0) this.z[s] += d / (h * v);
      if (u < pj) d += F.jumpStd * j;
      this.fundamental[s] *= Math.exp(d);
    }
    this.fHist[this.step % this.fHist.length].set(this.fundamental);
  }
  private shock(k: SimConfig["shocks"][number]) {
    for (let s = 0; s < this.nSec; s++) {
      if (k.symbol && this.cfg.universe.securities[s].symbol !== k.symbol) continue;
      if (k.kind === "fundamental") { this.fundamental[s] *= Math.exp(k.size); this.fHist[this.step % this.fHist.length].set(this.fundamental); }
      else { const g = this.rng.key(this.cfg.seed, STREAM.SHOCK, this.step, s); this.ex.cancelFraction(s, k.size, "LIQUIDITY_SHOCK", () => g.uniform()); }
    }
  }
  private actAgents() {
    const { seed } = this.cfg, g = this.rng.key(seed, STREAM.ACTIVATION, this.step), act = this.order;
    let n = 0;
    for (let a = 0; a < this.nAgents; a++) if (g.uniform() < this.actP[a]) act[n++] = a;
    this.rng.key(seed, STREAM.ORDERING, this.step).shuffle(act, n);
    for (let i = 0; i < n; i++) { const a = act[i]; this.ctx.rng.key(seed, STREAM.DECISION, this.step, a); const y = this.dyn.mode[a]; STRATEGIES[AGENT_TYPES[y]](a, y === this.agentType[a] ? this.traits[a] : this.otherTraits[a], this.ctx); }
  }
  private updateMarketData() {
    for (let s = 0; s < this.nSec; s++) {
      const m = this.ref(s), l = Math.log(m), r = l - Math.log(this.prevRef[s]); this.prevRef[s] = m;
      for (let k = 0; k < this.emaK.length; k++) this.ema[k][s] += this.emaK[k] * (l - this.ema[k][s]);
      this.ewVar[s] += this.kVol * (r * r - this.ewVar[s]);
      this.gain[s] += this.kRsi * (Math.max(0, r) - this.gain[s]); this.loss[s] += this.kRsi * (Math.max(0, -r) - this.loss[s]);
    }
  }
  private checkHalts(day: number) {
    const { volatilityHalt: v, marketCircuitBreaker: b } = this.cfg.rules, h = this.refHist[this.step % this.haltWindow];
    for (let s = 0; s < this.nSec; s++) {
      const past = h[s], now = this.prevRef[s]; h[s] = now;
      if (v.enabled && !this.ex.halted[s] && Math.abs(now / past - 1) * 100 >= v.movePct) this.halt(s, v.haltMinutes);
    }
    if (b.enabled && this.breakerDay !== day && (1 - this.indexLevel / this.indexPrevClose) * 100 >= b.dropPct) { this.breakerDay = day; for (let s = 0; s < this.nSec; s++) this.halt(s, b.haltMinutes); }
  }
  private halt(s: number, minutes: number) {
    const until = this.step + 1 + Math.round(minutes * this.spm);
    this.ex.halted[s] = 1; this.haltUntil[s] = Math.max(this.haltUntil[s], until); this.rec.halts++;
    for (const h of this.refHist) h[s] = this.prevRef[s]; // restart the window so one move triggers one halt
    this.digest.add(6); this.digest.add(s); this.opts.onEvent?.({ k: "halt", t: this.step, s, until });
  }
  private pushSeries() {
    for (let s = 0; s < this.nSec; s++) {
      const x = this.series![s], b = this.ex.books[s];
      x.mid.push(b.mid()); x.last.push(this.ex.lastPrice[s]); x.fundamental.push(this.fundamental[s]); x.bid.push(b.bids.bestPrice()); x.ask.push(b.asks.bestPrice()); x.volume.push(this.rec.stepVolume[s]);
    }
  }
  run(): RunResult { while (!this.done) this.advance(); return this.result(); }
  result(): RunResult {
    const r = this.rec.finish(this.basePrices), d = this.clock.dates;
    return {
      schema: RESULT_SCHEMA, engineVersion: ENGINE_VERSION, configHash: configHash(this.cfg), seed: this.cfg.seed,
      steps: this.step - this.startStep, stepsPerDay: this.clock.stepsPerDay, tradingDays: this.cfg.calendar.tradingDays, firstDate: d[this.startDay], lastDate: d[d.length - 1],
      ...r, index: this.indexSeries, eventDigest: this.digest.hex(), events: this.digest.count, accountingViolations: this.violations,
    };
  }
}
/** Everything needed to continue a simulation, as plain JSON. */
export interface SimState {
  schema: "polisim.state/1"; day: number; seed: number; stepsPerDay: number; agentTypes: number[]; nextOrderId: number; lastPrice: number[]; referencePrice: number[]; fundamental: number[]; fHist: number[][];
  ema: number[][]; ewVar: number[]; gain: number[]; loss: number[]; prevRef: number[]; refHist: number[][]; ledger: LedgerState; dynamics: DynamicsState;
}
export const stateHash = (x: SimState) => hashObject(x);
/** The configuration simulated before the observation window. Arms with the same warm-up configuration share one market state. */
export function warmConfig(cfg: SimConfig): SimConfig {
  const { warmup, ...rest } = cfg, c = withOverrides(rest as SimConfig, warmup!.set);
  c.name = "warm-up"; c.calendar.tradingDays = warmup!.days; c.shocks = []; delete c.diagnostics; return c;
}
/** The last few warm states, so the arms of one replication need not repeat the same warm-up. Affects speed only. */
const warmCache = new Map<string, SimState>();
export function warmState(cfg: SimConfig): SimState {
  const c = warmConfig(cfg), key = `${c.seed}:${configHash(c)}`; let x = warmCache.get(key);
  if (!x) { const s = new Simulation(c); while (!s.done) s.advance(); const { accountingViolations: bad } = s.result(); if (bad.length) throw new Error(`accounting violation during warm-up: ${bad[0]}`); x = s.snapshot(); if (warmCache.size > 3) warmCache.delete(warmCache.keys().next().value!); warmCache.set(key, x); }
  return x;
}
export const runSimulation = (cfg: SimConfig, opts?: RunOptions) => new Simulation(cfg, opts).run();
/** Hash of everything scientific in a result (wall-clock facts are never part of a RunResult). */
export const resultHash = (r: RunResult) => hashObject(r);
export { BUY, SELL, type Order };
