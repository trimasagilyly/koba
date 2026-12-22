/** Named configurations. Sources and verification status of the market rules: docs/MARKET_RULES.md. */
import { CONFIG_SCHEMA } from "./version.ts";
import { AGENT_TYPES, type PerType, type SimConfig } from "./config.ts";
import type { SettlementLeg } from "./clock.ts";

const per = (o: Partial<PerType>, d = 0): PerType => Object.fromEntries(AGENT_TYPES.map((t) => [t, o[t] ?? d])) as PerType;

/** "primary-text": the clause was read in a transcription of the legal act on LuatVietnam, a commercial legal database (signed scans were not compared).
 *  "official-summary": an exchange document describing the rule was read. "secondary": press, broker or search excerpts only. */
export type RuleStatus = "primary-text" | "official-summary" | "secondary" | "unverified" | "assumption" | "hypothetical";
/** One version of one rule. `from`/`to` are inclusive dates; null means unknown or still in force. `used`: the preset applies it. */
export interface RuleRecord { id: string; market: "HOSE" | "HNX" | "UPCoM" | "all"; label: string; status: RuleStatus; from: string | null; to: string | null; source: string; url: string | null; note: string; used: boolean }
const LV = "https://luatvietnam.vn/chung-khoan/", D15 = `${LV}quyet-dinh-15qd-hdtv-2023-ban-hanh-quy-che-hoat-dong-bu-tru-va-thanh-toan-giao-dich-chung-khoan-399615-d1.html`, D48 = `${LV}quyet-dinh-48qd-hdtv-2024-ban-hanh-quy-che-hoat-dong-bu-tru-va-thanh-toan-giao-dich-chung-khoan-399614-d1.html`, D39 = "https://luatvietnam.vn/co-cau-to-chuc/quyet-dinh-39-qd-hdtv-2025-ban-hanh-quy-che-hoat-dong-bu-tru-va-thanh-toan-giao-dich-chung-khoan-399130-d1.html", D109 = `${LV}quyet-dinh-109-qd-vsd-trung-tam-luu-ky-chung-khoan-228448-d1.html`, D17 = `${LV}quyet-dinh-17-qd-hdtv-2022-quy-che-niem-yet-va-giao-dich-chung-khoan-niem-yet-251892-d1.html`, D22 = `${LV}quyet-dinh-22-qd-hdtv-2025-ban-hanh-quy-che-niem-yet-va-giao-dich-chung-khoan-399805-d1.html`, D22B = `${LV}quyet-dinh-22-qd-hdtv-2026-ban-hanh-quy-che-niem-yet-va-giao-dich-chung-khoan-430733-d1.html`, D23 = `${LV}quyet-dinh-23-qd-hdtv-2025-ban-hanh-quy-che-dang-ky-va-quan-ly-giao-dich-chung-khoan-chua-niem-yet-399809-d1.html`, C120 = `${LV}thong-tu-120-2020-tt-btc-giao-dich-co-phieu-niem-yet-dang-ky-196778-d1.html`, C102 = `${LV}thong-tu-102-2021-tt-btc-213084-d1.html`, C101 = `${LV}thong-tu-101-2021-tt-btc-bo-tai-chinh-213137-d1.html`;
const HOSE25 = "https://static2.vietstock.vn/vietstock/2025/4/29/20250429_20250429___hose___quy_dinh_giao_dich_dang_website_hose.pdf", HNXQ3 = "https://static2.vietstock.vn/vietstock/2024/1/22/derivatives_20240122_2022_10_14_derivatives_market_highlight_q3_2022_final.pdf";
const R = (id: string, market: RuleRecord["market"], label: string, status: RuleStatus, from: string | null, to: string | null, source: string, url: string | null, note = "", used = false): RuleRecord => ({ id, market, label, status, from, to, source, url, note, used });
export const RULE_RECORDS: RuleRecord[] = [
  R("settlement", "all", "Settles T+2 after the close; tradable from the T+3 open", "official-summary", "2016-01-04", "2022-08-28", "HNX derivatives bulletin, third quarter 2022; Decision 211/QD-VSD (18 Dec 2015) not read", HNXQ3, "The first trade date is from a broker notice (excerpt)."),
  R("settlement", "all", "Settles T+2 before noon; tradable from the T+2 afternoon", "official-summary", "2022-08-29", "2023-08-09", "Decision 109/QD-VSD (19 Aug 2022): date read, attached regulation not read. Effect: HNX bulletin", D109, "The legal cycle was already T+2. The reform moved the hour, not the day."),
  R("settlement", "all", "T+2; brokers must credit cash and shares before 13:00", "primary-text", "2023-08-10", "2024-11-01", "Decision 15/QD-HDTV, Art. 4(4) and 10(2)", D15, "13:00 is a latest time, not the exact time."),
  R("settlement", "all", "T+2; brokers must credit cash and shares before 13:00", "primary-text", "2024-11-02", "2025-05-04", "Decision 48/QD-HDTV, Art. 11(2)", D48),
  R("settlement", "all", "T+2, usable from 13:00", "unverified", "2025-05-05", null, "Decision 39/QD-HDTV (29 Apr 2025): the attached regulation was not accessible", D39, "Very likely unchanged, but the clause was not read. Press excerpts report a late allocation on 27 Feb 2026.", true),
  R("settlement", "all", "Tradable on the purchase day (T+0)", "hypothetical", null, null, "Circular 120/2020, Art. 10(6): intraday trading waits for activation by the State Securities Commission", C120, "NOT a permitted practice for Vietnamese shares. No activation was found."),
  R("settlement", "all", "Tradable from the T+1 open", "hypothetical", null, null, "None", null, "Policy counterfactual."),
  R("band", "HOSE", "Daily price band 5%", "secondary", null, "2013-01-14", "Press excerpts", null, "The band matters for any test that starts before 2013-01-15."),
  R("band", "HOSE", "Daily price band 7% (first day 20%)", "primary-text", "2013-01-15", null, "Decision 17 (2022), 22 (2025), 22 (2026). Start date: press excerpts", D22B, "Matches the ceiling and floor of 18 of 18 HOSE stocks on 22 Dec 2026.", true),
  R("band", "HNX", "Daily price band 10% (first day 30%)", "primary-text", "2013-01-15", null, "Decision 22 (2026). Start date: press excerpts", D22B),
  R("band", "UPCoM", "Daily price band 15% (first day 40%)", "primary-text", "2015-07-01", null, "Decision 23 (2025), Art. 18. Start date: broker notice (excerpt)", D23, "The reference price is the previous day's volume-weighted average."),
  R("ticks", "HOSE", "Tick 10 / 50 / 100 VND below 10,000 / 50,000 / above", "primary-text", "2016-09-12", null, "Decision 17 (2022), 22 (2025), 22 (2026). Start date: excerpts", D22B, "", true),
  R("ticks", "HNX", "Tick 100 VND", "primary-text", "2022-03-31", null, "Decision 17 (2022), 22 (2025), 22 (2026)", D22B, "Start date is that of the oldest text read."),
  R("ticks", "UPCoM", "Tick 100 VND", "primary-text", "2025-05-05", null, "Decision 23 (2025), Art. 17", D23, "Start date is that of the oldest text read."),
  R("lot", "HOSE", "Round lot of 10 shares", "secondary", null, "2021-01-03", "Press excerpts", null),
  R("lot", "HOSE", "Round lot of 100 shares, at most 500,000 per order", "primary-text", "2021-01-04", null, "Decision 22 (2025), 22 (2026). Start date: press excerpts", D22B, "The maximum order size is not modelled.", true),
  R("oddLot", "HOSE", "Odd lots of 1-99 shares, limit orders only", "official-summary", "2022-09-12", null, "HOSE notice of 5 Sep 2022", "https://static2.vietstock.vn/vietstock/2022/9/5/20220905_1_1___hose__thong_bao_trien_khai_lo_le.pdf", "Not modelled. Started two weeks after the settlement reform."),
  R("sessions", "HOSE", "ATO 09:00-09:15, continuous 09:15-11:30 and 13:00-14:30, ATC 14:30-14:45", "official-summary", "2025-05-05", null, "HOSE summary of trading rules, 26 Apr 2025", HOSE25, "Negotiated trades to 15:00 are not modelled.", true),
  R("sessions", "HNX", "Continuous 09:00-11:30 and 13:00-14:30, ATC 14:30-14:45, after-hours to 15:00", "primary-text", "2022-03-31", null, "Decision 17 (2022), 22 (2025), 22 (2026)", D22B, "Not modelled."),
  R("priority", "all", "Price, then time", "primary-text", "2021-02-15", null, "Circular 120/2020, Art. 3(1)(a)", C120, "Exception: the HNX after-hours call allocates pro rata.", true),
  R("auction", "HOSE", "ATO and ATC orders rank ahead of all limit orders", "primary-text", "2022-03-31", "2025-05-04", "Decision 17 (2022), Art. 17", D17),
  R("auction", "HOSE", "ATO and ATC orders rank behind earlier limit buys at the ceiling and limit sells at the floor", "primary-text", "2025-05-05", null, "Decision 22 (2025), Art. 17; repeated in 22 (2026)", D22, "The simulator gives the same ranking by pricing them at the band. The regulation instead gives them a computed price (a buy: the highest of best bid plus one tick, best ask and reference price), so the auction PRICE can differ when they dominate one side.", true),
  R("tax", "all", "0.1% of the value of every sale, also at a loss", "primary-text", "2026-07-01", null, "Law 109/2025/QH15, Art. 13(2), consolidated text 112/VBHN-VPQH 2026", "https://luatvietnam.vn/thue/van-ban-hop-nhat-112-vbhn-vpqh-2026-luat-thue-thu-nhap-ca-nhan-435386-d5.html", "The same rate applied before under Circular 111/2013 (excerpt).", true),
  R("fee", "all", "Brokerage at most 0.45%; no minimum seen", "primary-text", "2022-01-01", null, "Circular 102/2021. Later amendments not checked", C102),
  R("fee", "all", "Exchange fee 0.027%, paid by the exchange member (0.018% on UPCoM)", "primary-text", "2022-01-01", null, "Circular 101/2021, item 4.1. Later amendments not checked", C101, "Basis of the optional maker fee of 3 basis points."),
  R("fee", "all", "Brokerage 0.15% each side", "assumption", null, null, "Value used by the original PoliSim", null, "Varies by broker.", true),
  R("short", "all", "No short selling; only shares on the account can be sold", "primary-text", "2021-02-15", null, "Circular 120/2020, Art. 7(3) and 11(5)", C120, "Covered short selling exists in the text but waits for activation. No activation was found.", true),
  R("prefunding", "all", "Foreign institutions may buy without full cash at order entry", "primary-text", "2024-11-02", null, "Circular 68/2024, Art. 9a", `${LV}thong-tu-68-2024-tt-btc-sua-doi-thong-tu-giao-dich-chung-khoan-tren-he-thong-giao-dich-366212-d1.html`, "Not modelled."),
];
/** Rules in force on a date, hypothetical ones and assumptions excluded. A rule without a known start is returned only if its end is known. */
export const rulesAt = (date: string, market: "HOSE" | "HNX" | "UPCoM") => RULE_RECORDS.filter((r) => (r.market === market || r.market === "all") && !["hypothetical", "assumption"].includes(r.status) && (r.from !== null || r.to !== null) && (r.from ?? "") <= date && date <= (r.to ?? "9999"));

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
