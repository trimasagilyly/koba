/** Exact decomposition of market-maker results on the synthetic vn-baseline market, one mechanism at a time. Usage: node maker_economics.mts [replications] */
import { writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { withOverrides, type SimConfig } from "../../core/config.ts";
import { preset } from "../../core/presets.ts";
import { deriveSeed } from "../../core/rng.ts";
import { runPool } from "../../experiments/run.ts";

const reps = Number(process.argv[2] ?? 40), workers = Number(process.argv[3] ?? availableParallelism());
const NEUTRAL = { volatilityWidening: 0, adverseSelectionWeight: 0, inventoryLimit: 0, lossLimit: 0, lossHalfLifeDays: 5, pauseDays: 5, minCapital: 0 };
const REAL = { "rules.fees.makerRate": 0.0003 }, ALL = { volatilityWidening: 1, adverseSelectionWeight: 1, inventoryLimit: 1, lossLimit: 0.005 };
const V: Record<string, Record<string, unknown>> = {
  "Phase I": {},
  "exchange fee only (3 bps, no tax)": REAL,
  "widening with volatility": { maker: { ...NEUTRAL, volatilityWidening: 1 } },
  "adverse-selection premium": { maker: { ...NEUTRAL, adverseSelectionWeight: 1 } },
  "position limit (1 quote)": { maker: { ...NEUTRAL, inventoryLimit: 1 } },
  "pause after losses": { maker: { ...NEUTRAL, lossLimit: 0.005 } },
  "all reactions": { maker: { ...NEUTRAL, ...ALL } },
  "all reactions, exchange fee only": { ...REAL, maker: { ...NEUTRAL, ...ALL } },
  "makers leave after 0.5% loss of wealth": { maker: { ...NEUTRAL, minCapital: 0.995 } },
  "no market makers": { "population.marketMaker": 0 },
};
const base = withOverrides(preset("vn-baseline"), { diagnostics: true, "calendar.tradingDays": 20, warmup: { days: 20, set: {} } }), names = Object.keys(V);
const cfg: SimConfig[] = names.flatMap((n) => Array.from({ length: reps }, (_, r) => ({ ...withOverrides(base, V[n]), seed: deriveSeed(20261224, r) })));
const KEYS = ["tradingReturnBps.marketMaker", "spreadCaptureBps.marketMaker", "adverseSelectionBps.marketMaker", "inventoryResultBps.marketMaker", "feesPaidBps.marketMaker", "makerPausedShare", "quotedSpreadBps", "depthMn", "twoSidedShare", "realizedVolDaily", "valueBn"], out: Record<string, number | null>[][] = names.map(() => []), risk: number[][] = names.map(() => []);
await runPool(cfg, workers, (r) => {
  if (!r.result) throw new Error(r.error); if (r.result.accountingViolations.length) throw new Error("accounting violation");
  const i = Math.floor(r.index / reps); out[i][r.index % reps] = r.result.metrics; const g = r.result.diagnostics!.groups.find((x) => x.type === "marketMaker"); if (g) risk[i].push(g.inventoryRisk);
});
const stat = (x: number[]) => { const m = x.reduce((a, b) => a + b, 0) / x.length, s = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1)); return { mean: m, se: s / Math.sqrt(x.length) }; };
const table = names.map((n, i) => ({ variant: n, set: V[n], ...Object.fromEntries(KEYS.map((k) => { const v = out[i].map((m) => m[k]).filter((x): x is number => x !== null && x !== undefined); return [k, v.length > 1 ? stat(v) : null]; })), inventoryRisk: risk[i].length > 1 ? stat(risk[i]) : null }));
writeFileSync(new URL("../benchmarks/phase2/maker_economics.json", import.meta.url), JSON.stringify({ schema: "polisim.study/1", study: "market-maker economics", data: "synthetic (preset vn-baseline)", warmup_days: 20, observation_days: 20, replications: reps, masterSeed: 20261224, units: "bps of the makers' wealth at the start of the observation window", table }, null, 1) + "\n");
for (const r of table) console.log(r.variant.padEnd(40), KEYS.map((k) => { const x = r[k as keyof typeof r] as { mean: number; se: number } | null; return x ? `${x.mean.toFixed(Math.abs(x.mean) < 1 ? 4 : 1)}` : "-"; }).join("  "));
