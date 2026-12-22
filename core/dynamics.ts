/**
 * Optional mechanisms that evolve from day to day. Every one is absent by default; an absent mechanism leaves results bit-identical.
 *
 *  - volatility : variance of news follows a persistent process (IMPOSED from outside the market)
 *  - attention  : traders act more often after unusually large index moves
 *  - switching  : fundamentalists and trend followers change camp by herding and perceived mispricing
 *  - flow       : noise traders share a persistent buy/sell imbalance
 *  - maker      : market makers react to volatility, adverse selection, inventory and losses
 *
 * Theory, units and stationarity conditions: docs/VOLATILITY_MECHANISMS.md and docs/MARKET_MAKER_ECONOMICS.md.
 */
import { AGENT_TYPES, type SimConfig } from "./config.ts";
import { Rng, STREAM } from "./rng.ts";

const ewma = (halfLife: number) => 1 - Math.pow(0.5, 1 / halfLife);
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const F = AGENT_TYPES.indexOf("fundamentalist"), M = AGENT_TYPES.indexOf("momentum");
export const isMaker = (type: number) => AGENT_TYPES[type] === "marketMaker" || AGENT_TYPES[type] === "volSensitiveMaker";

export interface DynamicsState {
  varMultiple: number; logVar: number; high: number; fastVar: number; slowVar: number; activity: number; flow: number; mode: number[];
  adverse: number[]; lastMid: number[]; lastInventory: number[]; pnlTrend: number[]; prevNav: number[]; prevPrice: number[]; startNav: number[]; pausedUntil: number[]; closed: number[];
}

export class Dynamics {
  private readonly cfg: SimConfig; private readonly type: Uint8Array; private readonly nSec: number; private readonly g = new Rng();
  /** Multiplies the variance of the day's news. Unconditional mean 1. */ varMultiple = 1;
  private logVar = 0; private high = 0; private z2 = 0;
  private fastVar = 0; private slowVar = 0; /** Multiplies the activity of all traders except makers. */ activity = 1;
  /** Noise traders buy with probability (1 + flow) / 2. */ flow = 0;
  /** Current strategy type per agent (differs from the original type only with switching). */ readonly mode: Uint8Array;
  readonly adverse: Float64Array; private readonly lastMid: Float64Array; private readonly lastInventory: Float64Array;
  private readonly pnlTrend: Float64Array; private readonly prevNav: Float64Array; private prevPrice: Float64Array; readonly startNav: Float64Array;
  /** First day a paused maker quotes again; Infinity after its capital is exhausted. */ readonly pausedUntil: Float64Array;
  readonly closed = { pauses: 0, exits: 0, makerDaysPaused: 0, makerDays: 0 };

  constructor(cfg: SimConfig, type: Uint8Array) {
    this.cfg = cfg; this.type = type; this.nSec = cfg.universe.securities.length; const N = type.length, S = this.nSec, m = cfg.maker ? N * S : 0, n = cfg.maker ? N : 0;
    this.mode = Uint8Array.from(type);
    this.adverse = new Float64Array(m); this.lastMid = new Float64Array(m); this.lastInventory = new Float64Array(m);
    this.pnlTrend = new Float64Array(n); this.prevNav = new Float64Array(n); this.startNav = new Float64Array(n); this.pausedUntil = new Float64Array(n); this.prevPrice = new Float64Array(S);
  }
  start(nav: (a: number) => number, prices: ArrayLike<number>) {
    if (!this.cfg.maker) return;
    for (let a = 0; a < this.type.length; a++) this.startNav[a] = this.prevNav[a] = nav(a);
    this.prevPrice = Float64Array.from(prices);
  }
  /** `standardised` holds each security's daily fundamental innovation divided by its unconditional volatility. */
  addInnovations(z2: number) { this.z2 = z2; }

  openDay(day: number) {
    const { seed, fundamental: { volatility: v }, flow } = this.cfg;
    if (v) {
      const g = this.g.key(seed, STREAM.VOLATILITY, day);
      if (v.kind === "logsv") {
        const e = v.logVarianceStd * g.normal();
        this.logVar = day === 0 ? e : v.persistence * this.logVar + Math.sqrt(1 - v.persistence ** 2) * e;
        this.varMultiple = Math.exp(this.logVar - v.logVarianceStd ** 2 / 2);
      } else if (v.kind === "regime") {
        const u = g.uniform();
        this.high = day === 0 ? Number(u < v.highShare) : this.high ? Number(u >= (1 - v.highShare) * (1 - v.persistence)) : Number(u < v.highShare * (1 - v.persistence));
        this.varMultiple = (this.high ? v.highMultiple : 1) / (1 - v.highShare + v.highShare * v.highMultiple);
      } else if (day > 0) this.varMultiple = 1 - v.alpha - v.beta + v.alpha * this.z2 + v.beta * this.varMultiple; // z2 = squared realised innovation
    }
    if (flow) { const e = flow.imbalanceStd * this.g.key(seed, STREAM.FLOW, day).normal(); this.flow = clamp(day === 0 ? e : flow.persistence * this.flow + Math.sqrt(1 - flow.persistence ** 2) * e, -1, 1); }
  }

  /** @param r index log return of the day  @param gap log(index / perceived value) */
  closeDay(day: number, r: number, gap: number, nav: (a: number) => number, prices: ArrayLike<number>, target: (a: number, s: number) => number) {
    const { attention: A, switching: W, maker: K, seed } = this.cfg, N = this.type.length;
    if (A) {
      const x = r * r;
      if (this.slowVar === 0) this.fastVar = this.slowVar = x;
      else {
        this.fastVar += ewma(A.halfLifeDays) * (x - this.fastVar); this.slowVar += ewma(A.baselineHalfLifeDays) * (x - this.slowVar);
        this.activity = clamp(Math.pow(this.fastVar / this.slowVar, A.elasticity / 2), 1 / A.maxMultiple, A.maxMultiple);
      }
    }
    if (W) {
      let c = 0, n = 0;
      for (let a = 0; a < N; a++) if (this.type[a] === F || this.type[a] === M) { n++; c += Number(this.mode[a] === M); }
      const dev = gap / this.cfg.universe.securities[0].dailyVol, p = 1 / (1 + Math.exp(-(W.predisposition + W.herding * ((2 * c) / Math.max(1, n) - 1) - W.misalignment * dev * dev)));
      for (let a = 0; a < N; a++) if (this.type[a] === F || this.type[a] === M) {
        this.g.key(seed, STREAM.SWITCHING, day, a);
        if (this.g.uniform() < W.reviewPerDay) this.mode[a] = this.g.uniform() < p ? M : F;
      }
    }
    if (K) {
      for (let a = 0; a < N; a++) if (isMaker(this.type[a])) {
        this.closed.makerDays++; if (this.pausedUntil[a] > day) this.closed.makerDaysPaused++;
        const v = nav(a); let passive = 0;
        for (let s = 0; s < this.nSec; s++) passive += target(a, s) * (prices[s] - this.prevPrice[s]);
        // Trading result of the day in units of wealth, net of the move of the inventory the maker wants to hold.
        this.pnlTrend[a] = this.pnlTrend[a] * (1 - ewma(K.lossHalfLifeDays)) + (v - this.prevNav[a] - passive) / this.startNav[a]; this.prevNav[a] = v;
        if (this.pausedUntil[a] > day + 1) continue;
        if (K.minCapital > 0 && v < K.minCapital * this.startNav[a]) { this.pausedUntil[a] = Infinity; this.closed.exits++; }
        else if (K.lossLimit > 0 && this.pnlTrend[a] < -K.lossLimit) { this.pausedUntil[a] = day + 1 + K.pauseDays; this.pnlTrend[a] = 0; this.closed.pauses++; }
      }
      this.prevPrice = Float64Array.from(prices);
    }
  }
  /** Average adverse price move after the maker's own fills, in ticks per share (exponentially weighted, updated at each requote). */
  observeFills(a: number, s: number, mid: number, inventory: number, tick: number): number {
    const i = a * this.nSec + s, d = inventory - this.lastInventory[i];
    if (this.lastMid[i] > 0 && d !== 0) this.adverse[i] += 0.1 * ((-Math.sign(d) * (mid - this.lastMid[i])) / tick - this.adverse[i]);
    this.lastMid[i] = mid; this.lastInventory[i] = inventory;
    return this.adverse[i];
  }
  snapshot(): DynamicsState {
    const c = this.closed;
    return { varMultiple: this.varMultiple, logVar: this.logVar, high: this.high, fastVar: this.fastVar, slowVar: this.slowVar, activity: this.activity, flow: this.flow, mode: [...this.mode], adverse: [...this.adverse], lastMid: [...this.lastMid], lastInventory: [...this.lastInventory], pnlTrend: [...this.pnlTrend], prevNav: [...this.prevNav], prevPrice: [...this.prevPrice], startNav: [...this.startNav], pausedUntil: [...this.pausedUntil], closed: [this.z2, c.pauses, c.exits] };
  }
  /** Copies state into this instance. Maker state is copied only if both configurations adapt; otherwise makers start fresh. */
  restore(d: DynamicsState) {
    this.varMultiple = d.varMultiple; this.logVar = d.logVar; this.high = d.high; this.fastVar = d.fastVar; this.slowVar = d.slowVar; this.activity = d.activity; this.flow = d.flow; this.z2 = d.closed[0]; this.mode.set(d.mode);
    if (this.cfg.maker && d.adverse.length === this.adverse.length) { this.adverse.set(d.adverse); this.lastMid.set(d.lastMid); this.lastInventory.set(d.lastInventory); this.pnlTrend.set(d.pnlTrend); this.prevNav.set(d.prevNav); this.prevPrice = Float64Array.from(d.prevPrice); this.startNav.set(d.startNav); this.pausedUntil.set(d.pausedUntil); }
  }
}
