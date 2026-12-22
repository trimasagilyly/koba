#!/usr/bin/env node
/** Headless PoliSim. `node cli/polisim.ts help` */
import { closeSync, existsSync, openSync, readFileSync, writeSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { validateConfig, withOverrides, configHash, type SimConfig } from "../core/config.ts";
import { METRICS } from "../core/metricDefs.ts";
import { PRESETS, preset } from "../core/presets.ts";
import { resultHash, runSimulation, type Command } from "../core/sim.ts";
import { ENGINE_VERSION } from "../core/version.ts";
import { BENCHMARKS } from "../experiments/benchmark-study.ts";
import { buildPlan, type ExperimentSpec } from "../experiments/design.ts";
import { defaultWorkers, runExperiment, runPool, verifyExperiment } from "../experiments/run.ts";
import { pythonBin, pythonEnv } from "../experiments/platform.ts";
import * as store from "../experiments/store.ts";

const HELP = `PoliSim ${ENGINE_VERSION} - headless research CLI

  presets                                   list built-in market configurations
  config    <preset> [--set path=json ...]  print a full configuration
  validate  <config.json|experiment.json>   check a file and explain any problem
  simulate  <preset|config.json> [--seed n] [--set path=json ...] [--out result.json] [--log run.ndjson]
  replay    <run.ndjson>                    re-run from a recorded command log and compare digests
  plan      <experiment.json|benchmark>     show the design without running it
  run       <experiment.json|benchmark> [--workers n] [--replications n]
                                            run or resume an experiment (Ctrl-C cancels safely)
  list                                      experiments in the workspace
  status    <experiment-id>
  cancel    <experiment-id>
  verify    <experiment-id> [--sample n]    independently re-run and compare every result hash
  analyze   <experiment-id>                 statistical analysis (Python)
  export    <experiment-id>                 build a replication package (Python)
  backup    [file.zip]                      copy the workspace into one checked ZIP file (Python)
  restore   <file.zip> [--to folder]        check a backup and unpack it into an empty folder (Python)
  batch     <configs.ndjson>                run many configurations, NDJSON to stdout
  data ...                                  dataset import and validation (Python)
  calibrate2 <plan.json> [--only MODEL]      calibration protocol 2: compare model variants on development data (Python)
  freeze | evaluate <protocol.json>         fix a protocol; then open a sealed data window once (Python)
  registry [--check FAMILY START END]       which data windows have been used (Python)
  calibrate <plan.json>                     simulated method of moments + out-of-sample comparison (Python)

Benchmarks: ${Object.keys(BENCHMARKS).join(", ")}
Workspace:  ${store.home()} (override with POLISIM_HOME)`;

const { values: v, positionals: pos } = parseArgs({ args: process.argv.slice(2).filter((_, i, a) => !["data", "calibrate2", "registry", "backup", "restore"].includes(a[0]) || i === 0), allowPositionals: true, options: { set: { type: "string", multiple: true }, seed: { type: "string" }, out: { type: "string" }, log: { type: "string" }, workers: { type: "string" }, replications: { type: "string" }, sample: { type: "string" }, json: { type: "boolean" }, help: { type: "boolean", short: "h" } } });
const [cmd, arg] = pos;
const need = (x: string | undefined, what: string) => { if (!x) throw new Error(`missing argument: ${what}`); return x; };
const int = (x: string | undefined, name: string) => { if (x === undefined) return undefined; const n = Number(x); if (!Number.isInteger(n) || n < 0) throw new Error(`--${name} must be a non-negative integer`); return n; };
const overrides = () => Object.fromEntries((v.set ?? []).map((s) => { const i = s.indexOf("="); if (i < 1) throw new Error(`--set expects path=value, got "${s}"`); const raw = s.slice(i + 1); try { return [s.slice(0, i), JSON.parse(raw)]; } catch { return [s.slice(0, i), raw]; } }));
const loadConfig = (x: string): SimConfig => { const c = withOverrides(existsSync(x) ? store.readJson<SimConfig>(x) : preset(x), overrides()); const seed = int(v.seed, "seed"); if (seed !== undefined) c.seed = seed; return c; };
const loadExperiment = (x: string): ExperimentSpec => { const s = structuredClone(BENCHMARKS[x] ?? (existsSync(x) ? store.readJson<ExperimentSpec>(x) : existsSync(store.expDir(x)) ? store.loadSpec(x) : (() => { throw new Error(`no such experiment file, id or benchmark: ${x}`); })())); const r = int(v.replications, "replications"); if (r !== undefined) s.replications = r; return s; };
const python = (...a: string[]) => { const r = spawnSync(pythonBin(store.REPO), ["-m", "polisim_research", ...a], { stdio: "inherit", env: pythonEnv(store.REPO, store.home()) }); if (r.error) throw new Error(`could not start Python (${r.error.message}). See OWNER_HANDOFF.md, "Install".`); process.exitCode = r.status ?? 1; };
const dur = (ms: number) => (ms < 60000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.floor(ms / 60000)}m${Math.round((ms % 60000) / 1000)}s`);

async function main() {
  if (!cmd || v.help || cmd === "help") return console.log(HELP);
  switch (cmd) {
    case "presets": for (const [k, p] of Object.entries(PRESETS)) console.log(`${k.padEnd(16)} ${p.title} - ${p.description}`); return;
    case "config": return console.log(JSON.stringify(loadConfig(need(arg, "preset")), null, 2));
    case "validate": {
      const o = store.readJson<SimConfig | ExperimentSpec>(need(arg, "file"));
      if ("hypothesis" in o) { const p = buildPlan(o); console.log(`valid experiment: ${p.experimentId}, ${p.runs.length} runs`); }
      else { const e = validateConfig(o); if (e.length) { console.error(`INVALID\n- ${e.join("\n- ")}`); process.exitCode = 1; } else console.log(`valid configuration, hash ${configHash(o)}`); }
      return;
    }
    case "simulate": {
      const c = loadConfig(need(arg, "preset or config.json")); let fd: number | null = null, buf = "";
      const put = (o: unknown) => { buf += JSON.stringify(o) + "\n"; if (buf.length > 1 << 20) { writeSync(fd!, buf); buf = ""; } };
      if (v.log) { fd = openSync(v.log, "w"); put({ type: "header", engine: ENGINE_VERSION, config: c }); }
      const t = performance.now(), r = runSimulation(c, fd === null ? {} : { onCommand: (x) => put({ type: "command", ...x }), onEvent: (x) => put({ type: "event", ...x }) }), ms = performance.now() - t;
      if (fd !== null) { put({ type: "footer", eventDigest: r.eventDigest, resultHash: resultHash(r) }); writeSync(fd, buf); closeSync(fd); }
      if (v.out) store.writeJson(v.out, r);
      if (v.json) return console.log(JSON.stringify(r));
      console.log(`${c.name}  seed ${c.seed}  ${r.tradingDays} trading days (${r.firstDate} to ${r.lastDate})  ${dur(ms)}\nconfig ${r.configHash.slice(0, 16)}  events ${r.events}  digest ${r.eventDigest}  result ${resultHash(r).slice(0, 16)}\naccounting ${r.accountingViolations.length ? "VIOLATED: " + r.accountingViolations.join("; ") : "conserved"}\n`);
      for (const [k, x] of Object.entries(r.metrics)) { const d = METRICS[k.split(".")[0]]; console.log(`${(d.label + (k.includes(".") ? `: ${k.split(".")[1]}` : "")).padEnd(42)} ${(x === null ? "n/a" : +x.toPrecision(5)).toString().padStart(14)}  ${d.unit}`); }
      return;
    }
    case "replay": {
      const lines = readFileSync(need(arg, "log file"), "utf8").trimEnd().split("\n").map((l) => JSON.parse(l) as { type: string } & Record<string, unknown>), head = lines[0], foot = lines[lines.length - 1];
      if (head.type !== "header" || foot.type !== "footer") throw new Error("not a complete PoliSim log (missing header or footer)");
      if (head.engine !== ENGINE_VERSION) throw new Error(`log was written by engine ${head.engine}; this is ${ENGINE_VERSION}`);
      const r = runSimulation(head.config as SimConfig, { replay: lines.filter((l) => l.type === "command") as unknown as Command[] }), ok = r.eventDigest === foot.eventDigest;
      console.log(`${ok ? "MATCH" : "MISMATCH"}  recorded ${foot.eventDigest}  replayed ${r.eventDigest}`); if (!ok) process.exitCode = 1; return;
    }
    case "plan": {
      const p = buildPlan(loadExperiment(need(arg, "experiment"))); console.log(`${p.experimentId}\n${p.spec.title}\nH: ${p.spec.hypothesis}\n${p.cells.length} cells x ${1 + p.spec.treatments.length} arms x ${p.spec.replications} replications = ${p.runs.length} runs (${p.spec.commonRandomNumbers ? "paired seeds" : "independent seeds"})\nDifferences between arms:`);
      for (const d of p.differences) console.log(`  ${d.path}: ${JSON.stringify(d.control)} -> ${Object.entries(d.treatments).map(([k, x]) => `${k}: ${JSON.stringify(x)}`).join(", ")}`);
      p.aliases.forEach((a) => console.log(`  alias ${a}`)); return;
    }
    case "run": {
      const ac = new AbortController(); process.once("SIGINT", () => { console.error("\ncancelling after current runs; run the same command to resume"); ac.abort(); }); process.once("SIGTERM", () => ac.abort());
      const w = int(v.workers, "workers"); let last = 0;
      const { plan, status } = await runExperiment(loadExperiment(need(arg, "experiment")), { workers: w || undefined, signal: ac.signal, onProgress: (s) => { if (Date.now() - last > 2000) { last = Date.now(); console.error(`${s.completed + s.failed}/${s.total} runs, ${dur(s.elapsedMs)}`); } } });
      console.log(`${plan.experimentId}\n${status.state}: ${status.completed} completed, ${status.failed} failed, ${dur(status.elapsedMs)} on ${status.workers} workers\n${store.expDir(plan.experimentId)}`); if (status.state !== "completed") process.exitCode = 1; return;
    }
    case "batch": { // machine interface for calibration: NDJSON configs in, NDJSON {index, metrics, daily} out
      const configs = readFileSync(need(arg, "configs.ndjson"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as SimConfig);
      await runPool(configs, int(v.workers, "workers") || defaultWorkers(), (r) => console.log(JSON.stringify(r.result ? { index: r.index, metrics: r.result.metrics, daily: r.result.daily, diagnostics: r.result.diagnostics } : { index: r.index, error: r.error }))); return;
    }
    case "list": for (const e of store.listExperiments()) console.log(`${e.id}  ${e.status?.state ?? "?"}  ${e.status?.completed}/${e.status?.total}  ${e.manifest.title}`); return;
    case "status": return console.log(JSON.stringify(store.readStatus(need(arg, "experiment id")), null, 2));
    case "cancel": { const id = need(arg, "experiment id"); if (store.readStatus(id)?.state !== "running") throw new Error("not running"); store.writeAtomic(join(store.expDir(id), "cancel"), ""); console.log("cancellation requested"); return; }
    case "verify": { const r = await verifyExperiment(need(arg, "experiment id"), int(v.sample, "sample") || Infinity); console.log(JSON.stringify(r, null, 2)); if (r.mismatches.length || r.missing.length || !r.specMatches) process.exitCode = 1; return; }
    case "analyze": case "export": case "calibrate": case "freeze": case "evaluate": return python(cmd, need(arg, "experiment id or file"));
    case "calibrate2": case "registry": case "data": case "backup": case "restore": return python(...process.argv.slice(2));
    default: throw new Error(`unknown command "${cmd}"; try: node cli/polisim.ts help`);
  }
}
main().catch((e) => { console.error(`error: ${(e as Error).message}`); process.exitCode = 1; });
