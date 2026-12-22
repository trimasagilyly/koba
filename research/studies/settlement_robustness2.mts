/** Settlement effects under different start-ups, horizons, model families, populations, liquidity regimes and fitted parameter sets.
 *  Synthetic market. Usage: node settlement_robustness2.mts [replications] [workers] [main|fitted] */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { withOverrides, type SimConfig } from "../../core/config.ts";
import { preset, SETTLEMENT } from "../../core/presets.ts";
import { deriveSeed } from "../../core/rng.ts";
import { runPool } from "../../experiments/run.ts";

const [reps, workers] = [Number(process.argv[2] ?? 24), Number(process.argv[3] ?? availableParallelism())], mode = process.argv[4] ?? "main"; // "main" or "fitted"
const here = (f: string) => new URL(`../benchmarks/phase2/${f}`, import.meta.url), MASTER = 20261225;
type O = Record<string, unknown>;
interface Scenario { group: string; name: string; set: O; days: number; warm: number; state: "common" | "own" }
const SV = { "fundamental.volatility": { kind: "logsv", logVarianceStd: 1.2, persistence: 0.95 } }, NEUTRAL = { volatilityWidening: 0, adverseSelectionWeight: 0, inventoryLimit: 0, lossLimit: 0, lossHalfLifeDays: 5, pauseDays: 5, minCapital: 0 };
const ADAPT = { maker: { ...NEUTRAL, volatilityWidening: 1, adverseSelectionWeight: 1, inventoryLimit: 1, lossLimit: 0.005 } }, S: Scenario[] = [];
const add = (group: string, name: string, set: O = {}, days = 10, warm = 20, state: Scenario["state"] = "common") => S.push({ group, name, set, days, warm, state });
add("reference", "20 days warm-up under T+2, then 10 days");
for (const w of [0, 60]) add("warm-up length", `${w} days warm-up, common state`, {}, 10, w);
for (const w of [20, 60]) add("time since the change", `rule already in force for ${w} days`, {}, 10, w, "own");
for (const d of [30, 90]) add("horizon", `${d} days observed`, {}, d);
add("model family", "news with stochastic volatility", SV); add("model family", "attention feedback", { attention: { elasticity: 1, halfLifeDays: 5, baselineHalfLifeDays: 120, maxMultiple: 10 } });
add("model family", "strategy switching", { switching: { reviewPerDay: 0.2, predisposition: 0, herding: 2, misalignment: 0.5 } }); add("model family", "makers react to risk", ADAPT); add("model family", "makers pay exchange fee only", { "rules.fees.makerRate": 0.0003 }); add("model family", "stochastic volatility and reacting makers", { ...SV, ...ADAPT });
add("population", "half the market makers", { "population.marketMaker": 10 }); add("population", "no market makers", { "population.marketMaker": 0 }); add("population", "twice the trend followers", { "population.momentum": 300 }); add("population", "all nine trader types", { __preset: "diverse" });
add("liquidity", "noise traders half as active", { "participation.noise": 0.015 }); add("liquidity", "noise traders twice as active", { "participation.noise": 0.06 });
if (existsSync(here("parameter_sets.json"))) for (const [i, p] of (JSON.parse(readFileSync(here("parameter_sets.json"), "utf8")) as { sets: { label: string; set: O }[] }).sets.entries()) add("fitted parameters", `${i + 1}: ${p.label}`, p.set, 60);

const ARMS = { "T+2 13:00": SETTLEMENT.T2_1300, "T+3 open (before Aug 2022)": SETTLEMENT.T3_open, "T+1 open (hypothetical)": SETTLEMENT.T1_open, "T+0 (hypothetical)": SETTLEMENT.T0 }, arms = Object.keys(ARMS) as (keyof typeof ARMS)[];
const KEYS = ["depthMn", "quotedSpreadBps", "realizedVolDaily", "valueBn", "pricingErrorBps", "giniChange"], mine = S.filter((s) => (s.group === "fitted parameters") === (mode === "fitted")), cfg: SimConfig[] = [];
for (const s of mine) for (let r = 0; r < reps; r++) for (const a of arms) {
  const { __preset, ...set } = s.set as O & { __preset?: string }, c = withOverrides(preset(__preset ?? "vn-baseline"), { ...set, "calendar.tradingDays": s.days, "rules.settlement": ARMS[a] });
  cfg.push({ ...(s.warm ? withOverrides(c, { warmup: { days: s.warm, set: s.state === "common" ? { "rules.settlement": ARMS["T+2 13:00"] } : {} } }) : c), seed: deriveSeed(MASTER, r) });
}
const M: (Record<string, number | null> | undefined)[] = [];
await runPool(cfg, workers, (r) => { if (!r.result) throw new Error(r.error); if (r.result.accountingViolations.length) throw new Error("accounting violation"); M[r.index] = r.result.metrics; }, undefined, arms.length);
const st = (x: number[]) => { const n = x.length, m = x.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)); return { mean: m, se: sd / Math.sqrt(n) }; };
const rows = mine.flatMap((s, i) => arms.slice(1).flatMap((a, j) => KEYS.map((k) => {
  const c: number[] = [], d: number[] = []; for (let r = 0; r < reps; r++) { const at = (i * reps + r) * arms.length, x = M[at]![k], y = M[at + j + 1]![k]; if (typeof x === "number" && typeof y === "number") { c.push(x); d.push(y - x); } }
  const b = st(c), e = st(d); return { group: s.group, scenario: s.name, arm: a, outcome: k, n: d.length, control: b.mean, effect: e.mean, se: e.se, relative_pct: k === "giniChange" ? null : (100 * e.mean) / b.mean, relative_se: k === "giniChange" ? null : (100 * e.se) / Math.abs(b.mean) };
})));
writeFileSync(here(`settlement_robustness2${mode === "fitted" ? "_fitted" : ""}.json`), JSON.stringify({ schema: "polisim.study/1", study: "settlement robustness, version 2", data: "synthetic", replications: reps, masterSeed: MASTER, scenarios: mine, rows }, null, 1) + "\n");
for (const r of rows.filter((x) => ["depthMn", "realizedVolDaily"].includes(x.outcome) && x.arm.startsWith("T+0"))) console.log(r.group.padEnd(22), r.scenario.padEnd(44), r.outcome.padEnd(18), `${r.relative_pct!.toFixed(2)}% (se ${r.relative_se!.toFixed(2)})`);
