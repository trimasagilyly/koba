/** Batch scheduler: worker pool, progress, cancellation, resumption, failure isolation. */
import { existsSync, rmSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import type { RunResult } from "../core/sim.ts";
import type { SimConfig } from "../core/config.ts";
import { ENGINE_VERSION } from "../core/version.ts";
import { buildPlan, type ExperimentSpec, type Plan, type PlannedRun } from "./design.ts";
import * as store from "./store.ts";

export interface PoolReply { index: number; started: string; ms: number; result?: RunResult; hash?: string; error?: string }
/** Run configs on `workers` threads; at most one result per worker is in memory. A worker takes `group` neighbours at a time (arms sharing a warm-up). */
export async function runPool(configs: SimConfig[], workers: number, onDone: (r: PoolReply) => void, shouldStop: () => boolean = () => false, group = 1): Promise<void> {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(workers, configs.length) }, async () => {
    let w: Worker | null = null;
    let mine: number[] = [];
    while ((mine.length || next < configs.length) && !shouldStop()) {
      if (!mine.length) { mine = Array.from({ length: Math.min(group, configs.length - next) }, (_, i) => next + i); next += mine.length; }
      const index = mine.shift()!;
      w ??= new Worker(new URL("./worker.ts", import.meta.url));
      const worker: Worker = w;
      const reply = await new Promise<PoolReply>((res) => {
        // Detach only our own listeners: Worker relies on internal ones for message delivery.
        const done = (r: PoolReply) => { worker.off("message", done); worker.off("error", onError); worker.off("exit", onExit); res(r); };
        const crash = (why: string) => { w = null; done({ index, started: new Date().toISOString(), ms: 0, error: `worker crashed: ${why}` }); };
        const onError = (e: unknown) => crash(String(e)), onExit = (c: number) => crash(`exit code ${c}`);
        worker.on("message", done); worker.on("error", onError); worker.on("exit", onExit);
        worker.postMessage({ index, config: configs[index] });
      });
      onDone(reply);
    }
    await (w as Worker | null)?.terminate();
  }));
}
export const defaultWorkers = () => Math.max(1, availableParallelism() - 1);

const isDone = (id: string, p: PlannedRun) => { const r = store.readRun(id, p.runId); return !!r && r.execution_status === "completed" && r.configuration_hash === p.configHash && r.random_seed === p.seed && r.model_version === ENGINE_VERSION; };

export async function runExperiment(spec: ExperimentSpec, opts: { workers?: number; onProgress?: (s: store.Status) => void; signal?: AbortSignal; maxRuns?: number } = {}): Promise<{ plan: Plan; status: store.Status }> {
  const plan = buildPlan(spec), id = plan.experimentId, dir = store.expDir(id), workers = opts.workers ?? defaultWorkers();
  const unlock = store.acquireLock(id);
  try {
    const git = store.gitState(), u = plan.runs[0].config.universe, cancelFile = join(dir, "cancel");
    rmSync(cancelFile, { force: true });
    if (!existsSync(join(dir, "manifest.json"))) {
      store.writeJson(join(dir, "experiment.json"), spec);
      const manifest: store.Manifest = {
        experiment_id: id, title: spec.title, hypothesis: spec.hypothesis, kind: spec.kind, created_at: new Date().toISOString(), engine_version: ENGINE_VERSION, git_commit: git.commit, git_dirty: git.dirty, node_version: process.version, platform: `${process.platform}/${process.arch}`,
        universe_status: u.status, dataset_id: u.datasetId, dataset_checksum: u.datasetChecksum,
        design: { cells: plan.cells.length, arms: [spec.control.label, ...spec.treatments.map((t) => t.label)], replications: spec.replications, total_runs: plan.runs.length, paired: spec.commonRandomNumbers, fraction: spec.fraction ?? [], aliases: plan.aliases },
        differences: plan.differences, primary_outcomes: spec.primaryOutcomes, secondary_outcomes: spec.secondaryOutcomes ?? [],
      };
      store.writeJson(join(dir, "manifest.json"), manifest);
    }
    let todo = plan.runs.filter((p) => !isDone(id, p));
    const status: store.Status = { state: "running", total: plan.runs.length, completed: plan.runs.length - todo.length, failed: 0, startedAt: new Date().toISOString(), updatedAt: "", pid: process.pid, workers, elapsedMs: 0 };
    if (opts.maxRuns !== undefined) todo = todo.slice(0, opts.maxRuns);
    const t0 = performance.now(); let last = -Infinity;
    const save = (force = false) => { const n = performance.now(); if (!force && n - last < 500) return; last = n; status.updatedAt = new Date().toISOString(); status.elapsedMs = Math.round(n - t0); store.writeJson(join(dir, "status.json"), status); opts.onProgress?.(status); };
    save(true);
    let cancelled = false, lastCheck = 0;
    const stop = () => { if (opts.signal?.aborted) cancelled = true; else if (performance.now() - lastCheck > 200) { lastCheck = performance.now(); cancelled ||= existsSync(cancelFile); } return cancelled; };
    await runPool(todo.map((p) => p.config), workers, (r) => {
      const p = todo[r.index], ok = !!r.result, valid = ok && r.result!.accountingViolations.length === 0;
      const record: store.RunRecord = {
        experiment_id: id, run_id: p.runId, hypothesis: spec.hypothesis, model_version: ENGINE_VERSION, git_commit: git.commit + (git.dirty ? "+dirty" : ""), dataset_id: u.datasetId, dataset_checksum: u.datasetChecksum, random_seed: p.seed,
        configuration: p.config, configuration_hash: p.configHash, treatment_variables: spec.treatmentVariables, control_variables: "all other configuration paths (verified identical across arms by buildPlan)",
        simulation_horizon: { trading_days: p.config.calendar.tradingDays, step_seconds: p.config.stepSeconds, first_date: r.result?.firstDate ?? null, last_date: r.result?.lastDate ?? null },
        execution_status: ok ? "completed" : "failed", error: r.error, started_at: r.started, runtime_ms: Math.round(r.ms), output_locations: [`runs/${p.runId}.json`, "tables/"], validation_status: valid ? "passed" : "failed",
        cell: p.cell, cell_label: p.cellLabel, factors: p.factors, arm: p.arm, arm_index: p.armIndex, replication: p.replication, result_hash: r.hash ?? null, result: r.result ?? null,
      };
      store.writeJson(store.runPath(id, p.runId), record);
      if (ok) status.completed++; else status.failed++;
      save();
    }, stop, spec.warmup?.state === "common" ? 1 + spec.treatments.length : 1);
    const finished = status.completed + status.failed === status.total;
    status.state = finished ? (status.failed ? "completed_with_failures" : "completed") : "cancelled";
    store.writeTables(id, plan); save(true); rmSync(cancelFile, { force: true });
    return { plan, status };
  } finally { unlock(); }
}

/** Independently re-execute stored runs and compare scientific result hashes. */
export async function verifyExperiment(id: string, sample = Infinity, workers = defaultWorkers()): Promise<{ checked: number; mismatches: string[]; missing: string[]; specMatches: boolean }> {
  const plan = buildPlan(store.loadSpec(id)), stride = Math.max(1, Math.ceil(plan.runs.length / sample)), pick = plan.runs.filter((_, i) => i % stride === 0);
  const missing: string[] = [], mismatches: string[] = [], expected = new Map<number, string>(), todo: PlannedRun[] = [];
  for (const p of pick) { const r = store.readRun(id, p.runId); if (r?.result_hash) { expected.set(todo.length, r.result_hash); todo.push(p); } else missing.push(p.runId); }
  await runPool(todo.map((p) => p.config), workers, (r) => { if (r.hash !== expected.get(r.index)) mismatches.push(todo[r.index].runId); });
  return { checked: todo.length, mismatches, missing, specMatches: plan.experimentId === id };
}
