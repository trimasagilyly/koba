"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { withOverrides, type SimConfig } from "../../core/config.ts";
import { preset, SETTLEMENT } from "../../core/presets.ts";
import type { ExperimentSpec } from "../../experiments/design.ts";
import type { AppState, Job } from "./types.ts";

export async function api<T>(url: string, o: { method?: string; body?: unknown; raw?: Blob } = {}): Promise<T> {
  const r = await fetch(url, { method: o.method ?? (o.body !== undefined || o.raw ? "POST" : "GET"), headers: { "x-polisim": "1", ...(o.body !== undefined ? { "content-type": "application/json" } : {}) }, body: o.raw ?? (o.body !== undefined ? JSON.stringify(o.body) : undefined) });
  const j = (await r.json()) as T & { error?: string };
  if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
  return j;
}

function createStore<T>(initial: T, load?: () => T | null, save?: (v: T) => void) {
  let v = initial, loaded = !load; const subs = new Set<() => void>();
  const get = () => { if (!loaded) { loaded = true; v = load?.() ?? v; } return v; };
  return { get, server: () => initial, set: (n: T) => { get(); v = n; save?.(n); subs.forEach((f) => f()); }, subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; } };
}
type Store<T> = ReturnType<typeof createStore<T>>;
export const useStore = <T,>(s: Store<T>) => useSyncExternalStore(s.subscribe, s.get, s.server);

/** The working draft shared by the Market, Agent and Experiment sections; kept in this browser until saved as a project. */
export interface Draft { project: string | null; note: string; config: SimConfig; spec: ExperimentSpec }
export const newSpec = (): ExperimentSpec => ({
  schema: "polisim.experiment/1", slug: "my-experiment", title: "New experiment", hypothesis: "", kind: "controlled", base: { preset: "vn-baseline" }, control: { label: "T+2 13:00", set: { "rules.settlement": SETTLEMENT.T2_1300 } }, treatments: [{ label: "T+0", set: { "rules.settlement": SETTLEMENT.T0 } }],
  treatmentVariables: ["rules.settlement"], factors: [], replications: 30, warmup: { days: 20, state: "common" }, masterSeed: 20260107, commonRandomNumbers: true, primaryOutcomes: ["quotedSpreadBps", "realizedVolDaily", "giniChange"], secondaryOutcomes: ["depthMn", "turnoverDaily"],
});
const KEY = "polisim.draft.3";
export const draft = createStore<Draft>({ project: null, note: "", config: preset("vn-baseline"), spec: newSpec() },
  () => { try { return typeof localStorage === "undefined" ? null : (JSON.parse(localStorage.getItem(KEY) ?? "null") as Draft | null); } catch { return null; } },
  (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage full or disabled: the draft lives until reload */ } });
export const setConfig = (set: Record<string, unknown>) => { const d = draft.get(); draft.set({ ...d, config: withOverrides(d.config, set) }); };
export const replaceConfig = (config: SimConfig) => draft.set({ ...draft.get(), config });
export const setSpec = (s: Partial<ExperimentSpec>) => { const d = draft.get(); draft.set({ ...d, spec: { ...d.spec, ...s } }); };
export const getPath = (o: unknown, path: string): unknown => path.split(".").reduce<unknown>((v, k) => (v as Record<string, unknown> | undefined)?.[k], o);

/** Workspace state, polled quickly only while something is running. */
const appState = createStore<{ data: AppState | null; error: string | null }>({ data: null, error: null });
let timer: ReturnType<typeof setTimeout> | null = null, users = 0;
export async function refresh() {
  if (timer) clearTimeout(timer);
  try { appState.set({ data: await api<AppState>("/api/state"), error: null }); } catch (e) { appState.set({ data: appState.get().data, error: (e as Error).message }); }
  if (timer) clearTimeout(timer);
  const busy = appState.get().data?.jobs.some((j) => j.state === "running" || j.state === "queued") || appState.get().data?.experiments.some((e) => e.status?.state === "running");
  if (users) timer = setTimeout(refresh, busy ? 1500 : 15000);
}
export function useAppState() {
  useEffect(() => { users++; if (users === 1) void refresh(); return () => { users--; }; }, []);
  return useStore(appState);
}
export function useApi<T>(url: string | null, version: unknown = 0) {
  const [r, set] = useState<{ url: string | null; data: T | null; error: string | null }>({ url: null, data: null, error: null });
  useEffect(() => {
    if (!url) return;
    let live = true;
    api<T>(url).then((data) => live && set({ url, data, error: null }), (e: Error) => live && set({ url, data: null, error: e.message }));
    return () => { live = false; };
  }, [url, version]);
  return r.url === url ? r : { url, data: null, error: null };
}
export async function submitJob(body: Record<string, unknown>): Promise<Job> { const j = await api<Job>("/api/jobs", { body }); void refresh(); return j; }

export const download = (name: string, content: string | Blob, type = "text/plain") => { const u = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type })), a = document.createElement("a"); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
const cell = (v: unknown) => { const s = v === null || v === undefined || (typeof v === "number" && Number.isNaN(v)) ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
export const csv = (head: string[], rows: unknown[][]) => [head, ...rows].map((r) => r.map(cell).join(",")).join("\n") + "\n";
export const num = (x: number | null | undefined, sig = 4): string => { if (x === null || x === undefined || !Number.isFinite(x)) return "–"; if (x === 0) return "0"; const a = Math.abs(x); return a >= 1e15 || a < 1e-5 ? x.toExponential(2) : a >= 10 ** (sig - 1) ? Math.round(x).toLocaleString("en-US") : x.toLocaleString("en-US", { maximumSignificantDigits: sig }); };
export const pval = (p: number | null | undefined) => (p === null || p === undefined ? "–" : p < 0.001 ? "<0.001" : p.toFixed(3));
export const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
export const duration = (ms: number) => (ms < 60000 ? `${(ms / 1000).toFixed(0)} s` : `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s`);
