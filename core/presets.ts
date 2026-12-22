/** Named configurations. Sources and verification status of the market rules: docs/MARKET_RULES.md. */
import { CONFIG_SCHEMA } from "./version.ts";
import { AGENT_TYPES, type PerType, type SimConfig } from "./config.ts";
import type { SettlementLeg } from "./clock.ts";

const per = (o: Partial<PerType>, d = 0): PerType => Object.fromEntries(AGENT_TYPES.map((t) => [t, o[t] ?? d])) as PerType;

export interface RuleRecord { id: string; label: string; status: "corroborated-secondary" | "unverified" | "experimental-assumption" | "hypothetical"; effective: string; source: string; note: string }
export const RULE_RECORDS: RuleRecord[] = [
  { id: "settlement.T2_1300", label: "T+2, securities and cash usable from 13:00", status: "corroborated-secondary", effective: "2022-08-29", source: "VSD Decision 109/QD-VSD (19 Aug 2022), as reported by luatvietnam.vn, hsc.com.vn, nhadautu.vn; later superseded by VSDC Decision 15/QD-HDTV (2023)", note: "Informally called 'T+2.5'. The primary text was not read in this project." },
  { id: "settlement.T3_open", label: "Tradable from the T+3 open", status: "corroborated-secondary", effective: "before 2022-08-29", source: "Inferred from the same reports: settlement at 15:30-16:00 on T+2, after the close", note: "Historical regime." },
  { id: "settlement.T0", label: "Immediate settlement", status: "hypothetical", effective: "n/a", source: "None. Press reports (2025-2026) describe intraday trading as under study.", note: "NOT an existing permitted practice for Vietnamese cash equities." },
  { id: "settlement.T1_open", label: "Tradable from the T+1 open", status: "hypothetical", effective: "n/a", source: "None", note: "Policy counterfactual." },
  { id: "band.7pct", label: "HOSE daily price band of 7%", status: "corroborated-secondary", effective: "current", source: "baodautu.vn report on the HOSE trading regulation; SSI iBoard feed, 22 Dec 2026", note: "Ceiling and floor of 18 of 18 sampled HOSE stocks equal 7% rounded inward to the tick." },
  { id: "lot.100", label: "Round lot of 100 shares", status: "corroborated-secondary", effective: "current", source: "baodautu.vn report on the HOSE trading regulation; SSI iBoard feed, 22 Dec 2026 (trading unit 100)", note: "Odd-lot board not modelled." },
  { id: "sessions", label: "ATO 09:00-09:15, continuous 09:15-11:30 and 13:00-14:30, ATC 14:30-14:45", status: "corroborated-secondary", effective: "current", source: "Vietcap and VNDIRECT KRX briefings (search excerpts)", note: "Post-close session not modelled." },
  { id: "auction.priority", label: "Auction market orders compete as limit orders at the band, by time", status: "unverified", effective: "KRX system, May 2025", source: "VNDIRECT KRX briefing (search excerpt); other sources conflict", note: "Verify before studying auctions." },
  { id: "ticks", label: "Tick 10 / 50 / 100 VND below 10,000 / 50,000 / above", status: "corroborated-secondary", effective: "current", source: "SSI iBoard feed, 22 Dec 2026: inferred from the ceiling and floor prices of 18 HOSE stocks between 1,600 and 243,500 VND", note: "All 18 fit this schedule. The regulation itself was not read." },
  { id: "tax.sell", label: "0.1% tax on sale value", status: "corroborated-secondary", effective: "current (reaffirmed 2026-07-01)", source: "thuvienphapluat.vn, luatvietnam.vn", note: "" },
  { id: "fee.broker", label: "Brokerage 0.15% each side", status: "experimental-assumption", effective: "n/a", source: "Value used by the original PoliSim", note: "Varies by broker." },
  { id: "short.disabled", label: "No short selling in cash equities", status: "corroborated-secondary", effective: "current", source: "Press reports (2025-2026) that short selling is only being studied", note: "" },
];

const leg = (lagDays: number, availableAt = "open"): { securities: SettlementLeg; cash: SettlementLeg } => ({ securities: { lagDays, availableAt }, cash: { lagDays, availableAt } });
export const SETTLEMENT = { T0: leg(0), T1_open: leg(1), T2_1300: leg(2, "13:00"), T3_open: leg(3) } as const;
export type SettlementPreset = keyof typeof SETTLEMENT;

const base: SimConfig = {
  schema: CONFIG_SCHEMA, name: "vn-synthetic-baseline", seed: 20260101,
  universe: {
    source: "Synthetic universe defined in core/presets.ts", status: "synthetic", datasetId: null, datasetChecksum: null,
    securities: [
      { symbol: "SYN1", initialPrice: 24000, sharesOutstanding: 900_000_000, dailyVol: 0.018, marketCorr: 0.6 },
      { symbol: "SYN2", initialPrice: 62000, sharesOutstanding: 400_000_000, dailyVol: 0.015, marketCorr: 0.6 },
      { symbol: "SYN3", initialPrice: 12500, sharesOutstanding: 600_000_000, dailyVol: 0.022, marketCorr: 0.5 },
    ],
  },
  calendar: { startDate: "2026-01-05", holidays: ["2026-01-01"], tradingDays: 10 },
  sessions: [
    { name: "ATO", start: "09:00", end: "09:15", type: "auction" }, { name: "Morning", start: "09:15", end: "11:30", type: "continuous" },
    { name: "Afternoon", start: "13:00", end: "14:30", type: "continuous" }, { name: "ATC", start: "14:30", end: "14:45", type: "auction" },
  ],
  stepSeconds: 60,
  fundamental: { overnightVarianceShare: 0.2, jumpsPerDay: 0, jumpStd: 0.03 },
  rules: {
    tickSchedule: [{ below: 10000, tick: 10 }, { below: 50000, tick: 50 }, { below: null, tick: 100 }], lotSize: 100, priceBandPct: 7, marketOrderCollarPct: 5, selfTrade: "cancelResting", orderTtlMinutes: 30,
    fees: { buyRate: 0.0015, sellRate: 0.0015, sellTaxRate: 0.001 }, settlement: SETTLEMENT.T2_1300,
    volatilityHalt: { enabled: false, movePct: 5, windowMinutes: 15, haltMinutes: 5 }, marketCircuitBreaker: { enabled: false, dropPct: 5, haltMinutes: 15 },
    shortSelling: { enabled: false, maxShortToNav: 0.5, borrowRateAnnual: 0.05 }, leverage: { maxLeverage: 1, marginRateAnnual: 0.12 },
  },
  population: per({ fundamentalist: 90, momentum: 150, noise: 240, marketMaker: 20 }),
  wealth: {
    total: 1_000_000_000_000, mode: "groupShares",
    groupShares: per({ fundamentalist: 0.35, momentum: 0.25, noise: 0.3, marketMaker: 0.1, liquidityConstrained: 0.05, institutional: 0.2, volSensitiveMaker: 0.05, riskTarget: 0.1, passiveIndex: 0.2 }),
    cashRatio: per({ fundamentalist: 0.4, momentum: 0.6, noise: 0.5, marketMaker: 0.5, liquidityConstrained: 0.2, institutional: 0.3, volSensitiveMaker: 0.5, riskTarget: 0.4, passiveIndex: 0.05 }),
    dispersion: per({ fundamentalist: 0.45, momentum: 0.65, noise: 0.8, marketMaker: 0.25, liquidityConstrained: 0.8, institutional: 0.4, volSensitiveMaker: 0.25, riskTarget: 0.4, passiveIndex: 0.4 }),
  },
  participation: per({ fundamentalist: 0.1, momentum: 0.03, noise: 0.03, marketMaker: 1, liquidityConstrained: 0.03, institutional: 0.05, volSensitiveMaker: 1, riskTarget: 0.05, passiveIndex: 0.02 }),
  strategies: {
    fundamentalist: { signalStd: 0.02, thresholdMean: 0.01, orderNavFraction: 0.01, infoDelayMinutes: 5, maxCrossTicks: 3 },
    momentum: { thresholdMean: 0.5, orderNavFraction: 0.01, aggressivenessTicks: 1, rsiCeiling: 85 },
    noise: { marketOrderProb: 0.2, limitOffsetTicks: 3, orderNavFraction: 0.01 },
    marketMaker: { riskAversion: 0.05, kappaPerTick: 0.7, horizonMinutes: 30, spreadMultiplier: 1, quoteNavFraction: 0.03, minHalfSpreadTicks: 0.5 },
    volSensitiveMaker: { withdrawVolRatio: 3, widenPerVolRatio: 0.5 },
    liquidityConstrained: { targetCashRatio: 0.2, needStd: 0.1, tolerance: 0.05, orderNavFraction: 0.02 },
    institutional: { tolerance: 0.01, childNavFraction: 0.01 }, riskTarget: { annualVolTarget: 0.15, maxExposure: 0.95, tolerance: 0.03, childNavFraction: 0.01 }, passiveIndex: { targetExposure: 0.95, tolerance: 0.005, childNavFraction: 0.01 },
  },
  risk: { maxPositionWeight: 0.5, watchlistSize: 3 },
  shocks: [],
};

export const PRESETS: Record<string, { title: string; description: string; build: () => SimConfig }> = {
  "vn-baseline": { title: "Vietnam-style market, synthetic securities", description: "HOSE-style rules with T+2 (13:00) settlement; 500 agents, 3 synthetic securities.", build: () => structuredClone(base) },
  tiny: { title: "Tiny deterministic test market", description: "60 agents, 1 security, 2 days. For smoke tests.", build: () => {
    const c = structuredClone(base); c.name = "tiny"; c.universe.securities = c.universe.securities.slice(0, 1); c.calendar.tradingDays = 2; c.wealth.total = 100_000_000_000;
    c.population = per({ fundamentalist: 12, momentum: 16, noise: 26, marketMaker: 6 }); return c; } },
  diverse: { title: "All nine strategy types", description: "Adds liquidity-constrained, institutional, volatility-sensitive maker, risk-targeting and passive investors.", build: () => {
    const c = structuredClone(base); c.name = "diverse"; c.population = per({ fundamentalist: 80, momentum: 120, noise: 180, marketMaker: 14, liquidityConstrained: 40, institutional: 20, volSensitiveMaker: 6, riskTarget: 20, passiveIndex: 20 }); return c; } },
  "scale-1000x50": { title: "1,000 agents, 50 synthetic securities", description: "Matches the dimensions of the original PoliSim (performance reference).", build: () => {
    const c = structuredClone(base); c.name = "scale-1000x50";
    c.universe.securities = Array.from({ length: 50 }, (_, i) => ({ symbol: `SYN${String(i + 1).padStart(2, "0")}`, initialPrice: 10000 + ((i * 7) % 40) * 1000, sharesOutstanding: 200_000_000 + i * 10_000_000, dailyVol: 0.014 + (i % 5) * 0.002, marketCorr: 0.5 }));
    c.population = per({ fundamentalist: 150, momentum: 600, noise: 200, marketMaker: 50 }); c.wealth.total = 20_000_000_000_000; c.risk.watchlistSize = 10; c.risk.maxPositionWeight = 0.3; c.calendar.tradingDays = 2; return c; } },
};
export function preset(name: string): SimConfig { const p = PRESETS[name]; if (!p) throw new Error(`unknown preset "${name}" (available: ${Object.keys(PRESETS).join(", ")})`); return p.build(); }

/** Behavioural responses are explicit treatments. Values echo what the original code changed implicitly with T+0. */
export const BEHAVIOURAL_RESPONSE: Record<string, unknown> = { "participation.noise": 0.06, "strategies.marketMaker.spreadMultiplier": 0.8, "strategies.momentum.aggressivenessTicks": 2 };
