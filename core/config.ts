import { CONFIG_SCHEMA } from "./version.ts";
import { parseTime, type SessionSpec, type SettlementLeg } from "./clock.ts";
import { hashObject } from "./hash.ts";

export const AGENT_TYPES = ["fundamentalist", "momentum", "noise", "marketMaker", "liquidityConstrained", "institutional", "volSensitiveMaker", "riskTarget", "passiveIndex"] as const;
export type AgentType = (typeof AGENT_TYPES)[number];
export type PerType = Record<AgentType, number>;

export interface SecurityConfig {
  symbol: string; initialPrice: number; sharesOutstanding: number;
  /** Std. dev. of daily log fundamental value, total (market + idiosyncratic). */
  dailyVol: number;
  /** Correlation of fundamental innovations with the common market factor, in [0,1]. */
  marketCorr: number;
}
export interface Shock { day: number; time: string; kind: "fundamental" | "liquidity"; /** fundamental: log change; liquidity: fraction of resting depth cancelled */ size: number; symbol?: string }

/** Persistent variance of news. All variants have unconditional mean variance equal to the configured daily volatility squared. */
export type VolatilitySpec =
  /** log variance multiple: AR(1) with this stationary standard deviation and daily persistence (|persistence| < 1). */
  | { kind: "logsv"; logVarianceStd: number; persistence: number }
  /** variance multiple h' = 1 - alpha - beta + alpha z^2 + beta h, z^2 = realised squared news of the day, alpha + beta < 1. */
  | { kind: "garch"; alpha: number; beta: number }
  /** two-state Markov chain; `highMultiple` = high / low variance, `highShare` = long-run share of high days, `persistence` = lag-1 autocorrelation of the state. */
  | { kind: "regime"; highMultiple: number; highShare: number; persistence: number };

export interface SimConfig {
  schema: typeof CONFIG_SCHEMA;
  name: string;
  seed: number;
  universe: { source: string; status: "synthetic" | "unverified" | "validated"; datasetId: string | null; datasetChecksum: string | null; securities: SecurityConfig[] };
  calendar: { startDate: string; holidays: string[]; tradingDays: number };
  sessions: SessionSpec[];
  stepSeconds: number;
  fundamental: { overnightVarianceShare: number; jumpsPerDay: number; jumpStd: number; /** Imposed volatility clustering; absent = constant variance. */ volatility?: VolatilitySpec };
  /** Attention feedback: activity of non-makers = (recent / habitual daily index variance)^(elasticity / 2), bounded. Absent = off. */
  attention?: { elasticity: number; halfLifeDays: number; baselineHalfLifeDays: number; maxMultiple: number };
  /** Fundamentalists and trend followers may change camp once a day. Absent = off. */
  switching?: { reviewPerDay: number; predisposition: number; herding: number; misalignment: number };
  /** Shared buy/sell imbalance of noise traders, daily AR(1). Absent = off. */
  flow?: { imbalanceStd: number; persistence: number };
  /** Economic reactions of market makers. Absent = Phase I behaviour. Zero switches a single reaction off. */
  maker?: {
    /** Spread multiple = max(1, volatility / baseline)^this. */ volatilityWidening: number;
    /** Share of the estimated adverse move per fill added to the half-spread. */ adverseSelectionWeight: number;
    /** Stop quoting the side that would push inventory further than this many quote sizes from its target. 0 = no limit. */ inventoryLimit: number;
    /** Pause when the exponentially weighted trading loss exceeds this share of starting wealth. 0 = never. */ lossLimit: number;
    lossHalfLifeDays: number; pauseDays: number;
    /** Leave for good when wealth falls below this share of starting wealth. 0 = never. */ minCapital: number;
  };
  /** Days simulated and discarded before measurement starts. `set` lists paths that hold other values during warm-up, e.g. the control arm's rule. */
  warmup?: { days: number; set: Record<string, unknown> };
  /** Adds the exact P&L decomposition by group and daily state series to the result. */
  diagnostics?: boolean;
  rules: {
    /** Ascending; `tick` applies to prices strictly below `below` (null = no upper bound). */
    tickSchedule: { below: number | null; tick: number }[];
    lotSize: number;
    priceBandPct: number | null;
    /** Protection collar for market orders when no price band is active. */
    marketOrderCollarPct: number;
    selfTrade: "cancelResting" | "cancelIncoming";
    orderTtlMinutes: number;
    fees: { buyRate: number; sellRate: number; sellTaxRate: number; /** Cost per side for market makers instead of the rates above; absent = same rates. */ makerRate?: number };
    settlement: { securities: SettlementLeg; cash: SettlementLeg };
    volatilityHalt: { enabled: boolean; movePct: number; windowMinutes: number; haltMinutes: number };
    marketCircuitBreaker: { enabled: boolean; dropPct: number; haltMinutes: number };
    shortSelling: { enabled: boolean; maxShortToNav: number; borrowRateAnnual: number };
    leverage: { maxLeverage: number; marginRateAnnual: number };
  };
  /** COMPOSITION only: number of agents per type. */
  population: PerType;
  /** WEALTH only: independent of composition. Aggregate always equals `total` exactly. */
  wealth: { total: number; mode: "perCapita" | "groupShares"; groupShares: PerType; cashRatio: PerType; dispersion: PerType };
  /** PARTICIPATION only: mean decisions per agent per minute. */
  participation: PerType;
  strategies: {
    fundamentalist: { signalStd: number; thresholdMean: number; orderNavFraction: number; infoDelayMinutes: number; maxCrossTicks: number };
    momentum: { thresholdMean: number; orderNavFraction: number; aggressivenessTicks: number; rsiCeiling: number };
    noise: { marketOrderProb: number; limitOffsetTicks: number; orderNavFraction: number };
    marketMaker: { riskAversion: number; kappaPerTick: number; horizonMinutes: number; spreadMultiplier: number; quoteNavFraction: number; minHalfSpreadTicks: number };
    volSensitiveMaker: { withdrawVolRatio: number; widenPerVolRatio: number };
    liquidityConstrained: { targetCashRatio: number; needStd: number; tolerance: number; orderNavFraction: number };
    institutional: { tolerance: number; childNavFraction: number };
    riskTarget: { annualVolTarget: number; maxExposure: number; tolerance: number; childNavFraction: number };
    passiveIndex: { targetExposure: number; tolerance: number; childNavFraction: number };
  };
  risk: { maxPositionWeight: number; watchlistSize: number };
  shocks: Shock[];
}

export const configHash = (c: SimConfig): string => { const { name: _n, seed: _s, ...rest } = c; return hashObject(rest); };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Paths that may be added to a configuration although they are absent by default. Setting one to null removes it. */
export const OPTIONAL_PATHS = ["fundamental.volatility", "attention", "switching", "flow", "maker", "warmup", "diagnostics", "rules.fees.makerRate"];
/** Returns a deep-copied config with dotted `path` replaced. Unknown paths throw: no silent typos. */
export function withOverrides(base: SimConfig, set: Record<string, unknown>): SimConfig {
  const c = structuredClone(base);
  for (const [path, value] of Object.entries(set)) {
    const keys = path.split(".");
    let o: unknown = c;
    for (const k of keys.slice(0, -1)) { if (!isObj(o) && !Array.isArray(o) || !(k in (o as object))) throw new Error(`unknown config path "${path}"`); o = (o as Record<string, unknown>)[k]; }
    const leaf = keys[keys.length - 1];
    if (OPTIONAL_PATHS.includes(path) && isObj(o)) { if (value === null) delete (o as Record<string, unknown>)[leaf]; else (o as Record<string, unknown>)[leaf] = structuredClone(value); continue; }
    if (typeof o !== "object" || o === null || !Object.hasOwn(o, leaf)) throw new Error(`unknown config path "${path}"`);
    (o as Record<string, unknown>)[leaf] = structuredClone(value);
  }
  return c;
}

/** Leaf-level differences between two configs (ignoring name and seed). */
export function diffConfigs(a: unknown, b: unknown, prefix = ""): { path: string; a: unknown; b: unknown }[] {
  if (isObj(a) && isObj(b)) {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].sort().filter((k) => prefix || (k !== "name" && k !== "seed"))
      .flatMap((k) => diffConfigs(a[k], b[k], prefix ? `${prefix}.${k}` : k));
  }
  return JSON.stringify(a) === JSON.stringify(b) ? [] : [{ path: prefix, a, b }];
}

export const tickSizeAt = (sched: SimConfig["rules"]["tickSchedule"], price: number) => {
  for (const r of sched) if (r.below === null || price < r.below) return r.tick;
  return sched[sched.length - 1].tick;
};

/** All problems, not just the first. Empty array = valid. */
export function validateConfig(c: SimConfig): string[] {
  const e: string[] = [];
  const num = (v: unknown, path: string, lo: number, hi: number, int = false) => {
    if (typeof v !== "number" || !Number.isFinite(v)) e.push(`${path}: must be a finite number`);
    else if (v < lo || v > hi) e.push(`${path}: ${v} outside [${lo}, ${hi}]`);
    else if (int && !Number.isInteger(v)) e.push(`${path}: must be an integer`);
  };
  try {
    if (c.schema !== CONFIG_SCHEMA) e.push(`schema: expected ${CONFIG_SCHEMA}, got ${c.schema}`);
    num(c.seed, "seed", 0, 2 ** 32 - 1, true);
    if (!c.universe.securities.length) e.push("universe.securities: at least one security required");
    if (c.universe.status !== "synthetic" && !c.universe.datasetChecksum) e.push("universe: non-synthetic data requires datasetChecksum");
    const seen = new Set<string>();
    c.universe.securities.forEach((s, i) => {
      const p = `universe.securities[${i}]`;
      if (!s.symbol || seen.has(s.symbol)) e.push(`${p}: missing or duplicate symbol "${s.symbol}"`);
      seen.add(s.symbol);
      num(s.initialPrice, `${p}.initialPrice`, 1, 1e9, true); num(s.sharesOutstanding, `${p}.sharesOutstanding`, 1, 1e13);
      num(s.dailyVol, `${p}.dailyVol`, 0, 0.5); num(s.marketCorr, `${p}.marketCorr`, 0, 1);
      if (s.initialPrice % tickSizeAt(c.rules.tickSchedule, s.initialPrice) !== 0) e.push(`${p}.initialPrice: ${s.initialPrice} is not on the tick grid`);
    });
    num(c.calendar.tradingDays, "calendar.tradingDays", 1, 10000, true);
    if (!/^\d{4}-\d\d-\d\d$/.test(c.calendar.startDate)) e.push("calendar.startDate: expected YYYY-MM-DD");
    num(c.stepSeconds, "stepSeconds", 1, 3600, true);
    let prev = -1;
    c.sessions.forEach((s, i) => {
      const a = parseTime(s.start), b = parseTime(s.end);
      if (a >= b) e.push(`sessions[${i}]: start must precede end`);
      if (a < prev) e.push(`sessions[${i}]: overlaps previous session`);
      if ((b - a) % c.stepSeconds) e.push(`sessions[${i}]: length is not a multiple of stepSeconds`);
      prev = b;
    });
    if (!c.sessions.some((s) => s.type === "continuous")) e.push("sessions: at least one continuous session required");
    num(c.fundamental.overnightVarianceShare, "fundamental.overnightVarianceShare", 0, 0.95);
    num(c.fundamental.jumpsPerDay, "fundamental.jumpsPerDay", 0, 50); num(c.fundamental.jumpStd, "fundamental.jumpStd", 0, 0.5);
    const v = c.fundamental.volatility;
    if (v) {
      const P = "fundamental.volatility";
      if (v.kind === "logsv") { num(v.logVarianceStd, `${P}.logVarianceStd`, 0, 3); num(v.persistence, `${P}.persistence`, 0, 0.999); }
      else if (v.kind === "garch") { num(v.alpha, `${P}.alpha`, 0, 1); num(v.beta, `${P}.beta`, 0, 0.999); if (v.alpha + v.beta > 0.999) e.push(`${P}: alpha + beta must be at most 0.999 (stationarity)`); }
      else if (v.kind === "regime") { num(v.highMultiple, `${P}.highMultiple`, 1, 100); num(v.highShare, `${P}.highShare`, 0.001, 0.999); num(v.persistence, `${P}.persistence`, 0, 0.999); }
      else e.push(`${P}.kind: expected logsv, garch or regime`);
    }
    if (c.attention) {
      num(c.attention.elasticity, "attention.elasticity", 0, 5); num(c.attention.halfLifeDays, "attention.halfLifeDays", 0.1, 250); num(c.attention.baselineHalfLifeDays, "attention.baselineHalfLifeDays", 1, 2500); num(c.attention.maxMultiple, "attention.maxMultiple", 1, 100);
      if (c.attention.baselineHalfLifeDays <= c.attention.halfLifeDays) e.push("attention.baselineHalfLifeDays: must exceed halfLifeDays");
    }
    if (c.switching) { num(c.switching.reviewPerDay, "switching.reviewPerDay", 0, 1); num(c.switching.predisposition, "switching.predisposition", -20, 20); num(c.switching.herding, "switching.herding", 0, 20); num(c.switching.misalignment, "switching.misalignment", 0, 100); if (c.universe.securities[0]?.dailyVol === 0) e.push("switching: needs a positive dailyVol"); }
    if (c.flow) { num(c.flow.imbalanceStd, "flow.imbalanceStd", 0, 1); num(c.flow.persistence, "flow.persistence", 0, 0.999); }
    if (c.maker) {
      num(c.maker.volatilityWidening, "maker.volatilityWidening", 0, 5); num(c.maker.adverseSelectionWeight, "maker.adverseSelectionWeight", 0, 10); num(c.maker.inventoryLimit, "maker.inventoryLimit", 0, 1e6);
      num(c.maker.lossLimit, "maker.lossLimit", 0, 1); num(c.maker.lossHalfLifeDays, "maker.lossHalfLifeDays", 0.1, 1000); num(c.maker.pauseDays, "maker.pauseDays", 0, 1000, true); num(c.maker.minCapital, "maker.minCapital", 0, 1);
    }
    if (c.rules.fees.makerRate !== undefined) { num(c.rules.fees.makerRate, "rules.fees.makerRate", 0, 0.1); if (c.rules.fees.makerRate > c.rules.fees.buyRate) e.push("rules.fees.makerRate: must not exceed buyRate"); }
    if (c.warmup) {
      num(c.warmup.days, "warmup.days", 1, 2500, true); if (c.warmup.days + c.calendar.tradingDays > 10000) e.push("warmup.days: warm-up plus trading days must not exceed 10000");
      for (const k of Object.keys(c.warmup.set)) if (/^(seed|universe|population|wealth|calendar|sessions|stepSeconds|risk|warmup|diagnostics|shocks)\b/.test(k)) e.push(`warmup.set: "${k}" cannot change between warm-up and observation`);
    }
    const r = c.rules;
    num(r.lotSize, "rules.lotSize", 1, 1e6, true);
    if (r.priceBandPct !== null) num(r.priceBandPct, "rules.priceBandPct", 0.1, 90);
    num(r.marketOrderCollarPct, "rules.marketOrderCollarPct", 0.1, 90);
    num(r.orderTtlMinutes, "rules.orderTtlMinutes", 1, 1e5);
    if (!["cancelResting", "cancelIncoming"].includes(r.selfTrade)) e.push("rules.selfTrade: invalid policy");
    for (const k of ["buyRate", "sellRate", "sellTaxRate"] as const) num(r.fees[k], `rules.fees.${k}`, 0, 0.1);
    for (const k of ["securities", "cash"] as const) {
      num(r.settlement[k].lagDays, `rules.settlement.${k}.lagDays`, 0, 10, true);
      if (r.settlement[k].availableAt !== "open") parseTime(r.settlement[k].availableAt);
    }
    r.tickSchedule.forEach((t, i) => {
      num(t.tick, `rules.tickSchedule[${i}].tick`, 1, 1e6, true);
      const last = i === r.tickSchedule.length - 1;
      if (last !== (t.below === null)) e.push(`rules.tickSchedule[${i}]: only the last row may (and must) have below=null`);
      if (t.below !== null) {
        if (i && (r.tickSchedule[i - 1].below ?? 0) >= t.below) e.push("rules.tickSchedule: must be ascending");
        if (t.below % t.tick || t.below % r.tickSchedule[i + 1]?.tick) e.push(`rules.tickSchedule[${i}]: boundary must lie on both adjacent grids`);
      }
    });
    num(r.volatilityHalt.movePct, "rules.volatilityHalt.movePct", 0.1, 90); num(r.volatilityHalt.windowMinutes, "rules.volatilityHalt.windowMinutes", 1, 600); num(r.volatilityHalt.haltMinutes, "rules.volatilityHalt.haltMinutes", 1, 600);
    num(r.marketCircuitBreaker.dropPct, "rules.marketCircuitBreaker.dropPct", 0.1, 90); num(r.marketCircuitBreaker.haltMinutes, "rules.marketCircuitBreaker.haltMinutes", 1, 600);
    num(r.shortSelling.maxShortToNav, "rules.shortSelling.maxShortToNav", 0, 10); num(r.shortSelling.borrowRateAnnual, "rules.shortSelling.borrowRateAnnual", 0, 2);
    num(r.leverage.maxLeverage, "rules.leverage.maxLeverage", 1, 10); num(r.leverage.marginRateAnnual, "rules.leverage.marginRateAnnual", 0, 2);
    let n = 0, gs = 0;
    for (const t of AGENT_TYPES) {
      num(c.population[t], `population.${t}`, 0, 1e6, true); n += c.population[t] || 0;
      num(c.participation[t], `participation.${t}`, 0, 60);
      num(c.wealth.groupShares[t], `wealth.groupShares.${t}`, 0, 1); if (c.population[t]) gs += c.wealth.groupShares[t];
      num(c.wealth.cashRatio[t], `wealth.cashRatio.${t}`, 0, 1); num(c.wealth.dispersion[t], `wealth.dispersion.${t}`, 0, 3);
    }
    if (n < 2) e.push("population: at least two agents required");
    if (c.wealth.mode === "groupShares" && gs <= 0) e.push("wealth.groupShares: populated groups have zero total share");
    num(c.wealth.total, "wealth.total", 1, 2 ** 52, true);
    const s = c.strategies;
    const walk = (o: Record<string, Record<string, number>>) => { for (const [k, v] of Object.entries(o)) for (const [kk, x] of Object.entries(v)) num(x, `strategies.${k}.${kk}`, 0, 1e4); };
    walk(s as unknown as Record<string, Record<string, number>>);
    if (s.marketMaker.riskAversion <= 0 || s.marketMaker.kappaPerTick <= 0) e.push("strategies.marketMaker: riskAversion and kappaPerTick must be > 0");
    num(s.noise.marketOrderProb, "strategies.noise.marketOrderProb", 0, 1);
    num(c.risk.maxPositionWeight, "risk.maxPositionWeight", 0.001, 1); num(c.risk.watchlistSize, "risk.watchlistSize", 1, 1e5, true);
    c.shocks.forEach((k, i) => {
      num(k.day, `shocks[${i}].day`, 0, c.calendar.tradingDays - 1, true); parseTime(k.time);
      if (k.kind === "liquidity") num(k.size, `shocks[${i}].size`, 0, 1); else if (k.kind === "fundamental") num(k.size, `shocks[${i}].size`, -0.9, 0.9); else e.push(`shocks[${i}].kind: invalid`);
      if (k.symbol && !seen.has(k.symbol)) e.push(`shocks[${i}].symbol: unknown "${k.symbol}"`);
    });
  } catch (err) { e.push(`malformed configuration: ${(err as Error).message}`); }
  return e;
}
