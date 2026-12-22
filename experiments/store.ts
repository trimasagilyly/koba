/** On-disk experiment registry. Every write is atomic (temp file + rename), so a crash never leaves a half-written run. */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { RunResult } from "../core/sim.ts";
import type { SimConfig } from "../core/config.ts";
import { METRICS } from "../core/metricDefs.ts";
import type { ExperimentSpec, Plan } from "./design.ts";
import { replaceFile } from "./platform.ts";

/** The interface sets POLISIM_REPO because bundlers rewrite import.meta.url. */
export const REPO = process.env.POLISIM_REPO ?? resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const home = () => resolve(process.env.POLISIM_HOME ?? join(REPO, "workspace"));
export const experimentsDir = () => join(home(), "experiments");
export const expDir = (id: string) => { if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`invalid experiment id "${id}"`); return join(experimentsDir(), id); };

export function writeAtomic(path: string, data: string) { mkdirSync(dirname(path), { recursive: true }); const t = `${path}.${process.pid}.tmp`; writeFileSync(t, data); replaceFile(t, path); }
export const writeJson = (p: string, v: unknown) => writeAtomic(p, JSON.stringify(v, null, 1));
export const readJson = <T>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;
export const fileSha256 = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");

export function gitState(): { commit: string; dirty: boolean } {
  try {
    const git = (...a: string[]) => execFileSync("git", ["-C", REPO, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return { commit: git("rev-parse", "HEAD"), dirty: git("status", "--porcelain", "--", "core", "experiments") !== "" };
  } catch { return { commit: "unknown", dirty: true }; }
}

export type RunStatus = "completed" | "failed";
export interface RunRecord {
  experiment_id: string; run_id: string; hypothesis: string; model_version: string; git_commit: string; dataset_id: string | null; dataset_checksum: string | null;
  random_seed: number; configuration: SimConfig; configuration_hash: string; treatment_variables: string[]; control_variables: string; simulation_horizon: { trading_days: number; step_seconds: number; first_date: string | null; last_date: string | null };
  execution_status: RunStatus; error?: string; started_at: string; runtime_ms: number; output_locations: string[]; validation_status: "passed" | "failed";
  cell: number; cell_label: string; factors: Record<string, string>; arm: string; arm_index: number; replication: number; result_hash: string | null; result: RunResult | null;
}
export type ExperimentState = "running" | "completed" | "completed_with_failures" | "cancelled" | "interrupted";
export interface Status { state: ExperimentState; total: number; completed: number; failed: number; startedAt: string; updatedAt: string; pid: number; workers: number; elapsedMs: number }
export interface Manifest {
  experiment_id: string; title: string; hypothesis: string; kind: string; created_at: string; engine_version: string; git_commit: string; git_dirty: boolean; node_version: string; platform: string;
  universe_status: string; dataset_id: string | null; dataset_checksum: string | null; design: { cells: number; arms: string[]; replications: number; total_runs: number; paired: boolean; fraction: string[]; aliases: string[] };
  differences: Plan["differences"]; primary_outcomes: string[]; secondary_outcomes: string[];
}

export const runPath = (id: string, runId: string) => join(expDir(id), "runs", `${runId}.json`);
export const readRun = (id: string, runId: string): RunRecord | null => { try { return readJson<RunRecord>(runPath(id, runId)); } catch { return null; } };
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === "EPERM"; } };
export function readStatus(id: string): Status | null {
  const p = join(expDir(id), "status.json"); if (!existsSync(p)) return null;
  const s = readJson<Status>(p);
  if (s.state === "running" && !alive(s.pid)) s.state = "interrupted";
  return s;
}
export interface ExperimentSummary { id: string; manifest: Manifest; status: Status | null; hasAnalysis: boolean }
export function listExperiments(): ExperimentSummary[] {
  if (!existsSync(experimentsDir())) return [];
  return readdirSync(experimentsDir()).filter((d) => existsSync(join(experimentsDir(), d, "manifest.json"))).map((id) => ({ id, manifest: readJson<Manifest>(join(expDir(id), "manifest.json")), status: readStatus(id), hasAnalysis: existsSync(join(expDir(id), "analysis", "analysis.json")) })).sort((a, b) => (a.manifest.created_at < b.manifest.created_at ? 1 : -1));
}
export const loadSpec = (id: string) => readJson<ExperimentSpec>(join(expDir(id), "experiment.json"));

export function acquireLock(id: string) {
  const p = join(expDir(id), "lock"); mkdirSync(expDir(id), { recursive: true });
  for (let i = 0; i < 2; i++) {
    try { writeFileSync(p, String(process.pid), { flag: "wx" }); return () => rmSync(p, { force: true }); }
    catch { const pid = Number(readFileSync(p, "utf8")); if (pid && alive(pid)) throw new Error(`experiment ${id} is already running (pid ${pid})`); rmSync(p, { force: true }); }
  }
  throw new Error(`could not lock ${id}`);
}
const csvCell = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
export const toCsv = (rows: Record<string, unknown>[]) => { const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))]; return [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\n") + "\n"; };

/** Flat tables consumed by the statistical layer. Rebuilt from run files, reading one at a time. */
export function writeTables(id: string, plan: Plan) {
  const runs: Record<string, unknown>[] = [], groups: Record<string, unknown>[] = [], secs: Record<string, unknown>[] = [], daily: Record<string, unknown>[] = [];
  for (const p of plan.runs) {
    const r = readRun(id, p.runId); if (!r?.result) continue;
    const key = { run_id: r.run_id, cell: r.cell, cell_label: r.cell_label, ...Object.fromEntries(Object.entries(r.factors).map(([k, v]) => [`factor:${k}`, v])), arm: r.arm, arm_index: r.arm_index, replication: r.replication, seed: r.random_seed };
    runs.push({ ...key, result_hash: r.result_hash, validation_status: r.validation_status, ...r.result.metrics });
    for (const g of r.result.distribution.groups) groups.push({ ...key, ...g });
    for (const s of r.result.perSecurity) secs.push({ ...key, symbol: s.symbol, ...s.metrics });
    for (const d of r.result.daily) daily.push({ run_id: r.run_id, ...d });
  }
  const dir = join(expDir(id), "tables");
  writeJson(join(dir, "metrics.json"), METRICS);
  writeAtomic(join(dir, "runs.csv"), toCsv(runs)); writeAtomic(join(dir, "groups.csv"), toCsv(groups)); writeAtomic(join(dir, "securities.csv"), toCsv(secs)); writeAtomic(join(dir, "daily_prices.csv"), toCsv(daily));
}
