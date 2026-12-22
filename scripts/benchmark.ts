/** Measures runtime, memory and scaling; writes docs/performance.json. Run on an idle machine: node scripts/benchmark.ts
 *  Every case runs in its own process, one warm-up run first, so that peak memory belongs to that case. */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { availableParallelism, cpus, totalmem } from "node:os";
import { fileURLToPath } from "node:url";
import { preset } from "../core/presets.ts";
import { Simulation } from "../core/sim.ts";
import { ENGINE_VERSION } from "../core/version.ts";
import { deriveSeed } from "../core/rng.ts";
import { runPool } from "../experiments/run.ts";
import { withOverrides, type SimConfig } from "../core/config.ts";

const scaled = (agents: number, secs: number) => { const c = preset("scale-1000x50"), f = agents / 1000; c.universe.securities = c.universe.securities.slice(0, secs); c.risk.watchlistSize = Math.min(10, secs); for (const k of ["fundamentalist", "momentum", "noise", "marketMaker"] as const) c.population[k] = Math.round(c.population[k] * f); c.wealth.total *= f; return c; };
const CASES: Record<string, () => SimConfig> = { "Tiny (60 agents, 1 security, 2 days)": () => preset("tiny"), "Vietnam-style baseline (500 agents, 3 securities, 10 days)": () => preset("vn-baseline"), "All nine strategies (500 agents, 3 securities, 10 days)": () => preset("diverse"), "Legacy dimensions (1,000 agents, 50 securities, 2 days)": () => preset("scale-1000x50"),
  "250 agents, 50 securities": () => scaled(250, 50), "500 agents, 50 securities": () => scaled(500, 50), "2,000 agents, 50 securities": () => scaled(2000, 50), "4,000 agents, 50 securities": () => scaled(4000, 50), "1,000 agents, 10 securities": () => scaled(1000, 10), "1,000 agents, 25 securities": () => scaled(1000, 25) };
const median = (x: number[]) => [...x].sort((a, b) => a - b)[Math.floor(x.length / 2)], self = fileURLToPath(import.meta.url);

const [mode, arg] = process.argv.slice(2);
if (mode === "case") {
  const c = CASES[arg](), one = (seed: number) => { const s = new Simulation({ ...c, seed }), t = performance.now(), r = s.run(); return { ms: performance.now() - t, r, agents: s.nAgents }; };
  one(1); const runs = [2, 3, 4, 5, 6].map(one), r = runs[0];
  console.log(JSON.stringify({ name: arg, steps: r.r.steps, medianMs: median(runs.map((x) => x.ms)), minMs: Math.min(...runs.map((x) => x.ms)), maxMs: Math.max(...runs.map((x) => x.ms)), eventsPerSecond: Math.round(median(runs.map((x) => x.r.events / (x.ms / 1000)))), events: median(runs.map((x) => x.r.events)), peakRssMb: Math.round(process.resourceUsage().maxRSS / 1024) }));
} else if (mode === "legacy") {
  const { loadLegacyStocks, runLegacy, withSeededRandom } = await import("../tests/legacy/harness.ts"); loadLegacyStocks();
  const one = (seed: number) => { const t = performance.now(); withSeededRandom(seed, () => runLegacy({ settlement: "T+0", ticks: 510 })); return performance.now() - t; };
  one(1); const ms = [2, 3, 4].map(one); console.log(JSON.stringify({ name: "Original engine, 510 ticks", steps: 510, medianMs: median(ms), minMs: Math.min(...ms), maxMs: Math.max(...ms), peakRssMb: Math.round(process.resourceUsage().maxRSS / 1024) }));
} else if (mode === "batch") {
  const base = preset("vn-baseline"), cfgs = Array.from({ length: 90 }, (_, i) => withOverrides(base, { seed: deriveSeed(7, i) })), w = Number(arg), t = performance.now(); let bad = 0;
  await runPool(cfgs, w, (r) => { if (!r.result || r.result.accountingViolations.length) bad++; }); const ms = performance.now() - t;
  console.log(JSON.stringify({ workers: w, runs: 90, seconds: ms / 1000, runsPerSecond: 90 / (ms / 1000), failed: bad, peakRssMb: Math.round(process.resourceUsage().maxRSS / 1024) }));
} else {
  const child = (...a: string[]) => { const o = JSON.parse(execFileSync(process.execPath, [self, ...a], { encoding: "utf8" })); console.log(a.join(" "), JSON.stringify(o)); return o; };
  const out = { measuredAt: new Date().toISOString(), engine: ENGINE_VERSION, node: process.version, cpu: cpus()[0].model, logicalCpus: availableParallelism(), memoryGb: Math.round(totalmem() / 1e9), cases: Object.keys(CASES).map((k) => child("case", k)), legacy: child("legacy"), batch: [...new Set([1, 2, 3, availableParallelism()])].map((w) => child("batch", String(w))) };
  writeFileSync(new URL("../docs/performance.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
}
