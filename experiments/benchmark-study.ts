/** The initial benchmark study: settlement-cycle shortening. Settlement-only first, then interactions, then explicit behavioural responses. */
import { BEHAVIOURAL_RESPONSE, SETTLEMENT } from "../core/presets.ts";
import { AGENT_TYPES } from "../core/config.ts";
import { EXPERIMENT_SCHEMA, type ExperimentSpec } from "./design.ts";

const s = (k: keyof typeof SETTLEMENT) => ({ "rules.settlement": SETTLEMENT[k] });
const PRIMARY = ["quotedSpreadBps", "depthMn", "realizedVolDaily", "pricingErrorBps", "giniChange"];
const SECONDARY = ["effectiveSpreadBps", "priceImpactBps", "turnoverDaily", "varianceRatio30", "downJumps", "flashCrashes", "settlementBlockedValueBn", "theilBetweenChange", "top10Share", ...["fundamentalist", "momentum", "noise", "marketMaker"].map((t) => `tradingReturnBps.${t}`)];
const uniform = (v: number) => Object.fromEntries(AGENT_TYPES.map((t) => [t, v]));
const common = { schema: EXPERIMENT_SCHEMA, base: { preset: "vn-baseline" }, masterSeed: 20260107, commonRandomNumbers: true, primaryOutcomes: PRIMARY, secondaryOutcomes: SECONDARY } as const;

export const BENCHMARKS: Record<string, ExperimentSpec> = {
  "settlement-only": {
    ...common, slug: "settlement-only", kind: "controlled", title: "Settlement cycle, all else equal",
    hypothesis: "Shortening settlement from T+2 (13:00) to T+1 or T+0, with every other parameter fixed, changes liquidity, price efficiency, volatility or wealth inequality. Two-sided; the null of no effect may stand.",
    control: { label: "T+2 13:00", set: s("T2_1300") }, treatments: [{ label: "T+1", set: s("T1_open") }, { label: "T+0", set: s("T0") }], treatmentVariables: ["rules.settlement"], factors: [], replications: 200,
  },
  "settlement-interactions": {
    ...common, slug: "settlement-interactions", kind: "controlled", title: "Settlement cycle x market conditions",
    hypothesis: "The effect of T+0 versus T+2 depends on market-maker share, wealth concentration, transaction costs, maker risk aversion, participation, price band and liquidity shocks. Two-sided for every interaction.",
    control: { label: "T+2 13:00", set: s("T2_1300") }, treatments: [{ label: "T+0", set: s("T0") }], treatmentVariables: ["rules.settlement"],
    factors: [
      { name: "makers", levels: [{ label: "10", set: { "population.marketMaker": 10, "population.noise": 250 } }, { label: "40", set: { "population.marketMaker": 40, "population.noise": 220 } }] },
      { name: "wealthDispersion", levels: [{ label: "low", set: { "wealth.dispersion": uniform(0.3) } }, { label: "high", set: { "wealth.dispersion": uniform(1.2) } }] },
      { name: "costs", levels: [{ label: "zero", set: { "rules.fees": { buyRate: 0, sellRate: 0, sellTaxRate: 0 } } }, { label: "double", set: { "rules.fees": { buyRate: 0.003, sellRate: 0.003, sellTaxRate: 0.002 } } }] },
      { name: "makerRiskAversion", levels: [{ label: "0.02", set: { "strategies.marketMaker.riskAversion": 0.02 } }, { label: "0.15", set: { "strategies.marketMaker.riskAversion": 0.15 } }] },
      { name: "participation", levels: [{ label: "half", set: { "participation.fundamentalist": 0.05, "participation.momentum": 0.015, "participation.noise": 0.015 } }, { label: "double", set: { "participation.fundamentalist": 0.2, "participation.momentum": 0.06, "participation.noise": 0.06 } }] },
      { name: "priceBand", levels: [{ label: "3%", set: { "rules.priceBandPct": 3 } }, { label: "10%", set: { "rules.priceBandPct": 10 } }] },
      { name: "liquidityShock", levels: [{ label: "none", set: { shocks: [] } }, { label: "90% depth, day 5", set: { shocks: [{ day: 5, time: "10:00", kind: "liquidity", size: 0.9 }, { day: 5, time: "10:01", kind: "fundamental", size: -0.03 }] } }] },
    ],
    fraction: ["E=ABC", "F=BCD", "G=ACD"], replications: 40,
  },
  "settlement-behavioural": {
    ...common, slug: "settlement-behavioural", kind: "behavioural", title: "Settlement with assumed behavioural responses",
    hypothesis: "If traders ALSO became more active and makers quoted tighter under T+0 (assumed, not estimated), outcomes would differ from the settlement-only effect. Decomposes the bundle hidden inside the original PoliSim comparison.",
    control: { label: "T+2 13:00", set: s("T2_1300") },
    treatments: [{ label: "T+0 only", set: s("T0") }, { label: "Behaviour only", set: BEHAVIOURAL_RESPONSE }, { label: "T+0 and behaviour", set: { ...s("T0"), ...BEHAVIOURAL_RESPONSE } }],
    treatmentVariables: ["rules.settlement", ...Object.keys(BEHAVIOURAL_RESPONSE)], factors: [], replications: 200,
  },
};
