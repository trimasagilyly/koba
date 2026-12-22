import { execFile, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { NextResponse } from "next/server";
import { pythonBin, pythonEnv } from "../../experiments/platform.ts";
import * as store from "../../experiments/store.ts";
import type { Job } from "./types.ts";

export const dir = (...p: string[]) => join(store.home(), ...p);
export const listDirs = (p: string) => (existsSync(p) ? readdirSync(p, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith(".")).map((d) => d.name) : []);
export const isId = (x: unknown): x is string => typeof x === "string" && /^[a-z0-9][a-z0-9-]*$/.test(x);

class HttpError extends Error { status: number; constructor(status: number, m: string) { super(m); this.status = status; } }
export const fail = (status: number, m: string): never => { throw new HttpError(status, m); };

/** This server can start processes, so it answers only this machine, and state changes need a header that other sites cannot send. */
export function handle<C>(fn: (req: Request, ctx: C) => Promise<unknown> | unknown) {
  return async (req: Request, ctx: C) => {
    try {
      const host = (req.headers.get("host") ?? "").replace(/:\d+$/, "");
      if (!["localhost", "127.0.0.1", "[::1]"].includes(host) && !process.env.POLISIM_ALLOW_REMOTE) fail(403, "PoliSim answers only requests from this computer");
      if (req.method !== "GET" && req.headers.get("x-polisim") !== "1") fail(403, "missing x-polisim header");
      const r = await fn(req, ctx);
      return r instanceof Response ? r : NextResponse.json(r);
    } catch (e) { if (!(e instanceof HttpError)) console.error(req.method, req.url, e); return NextResponse.json({ error: (e as Error).message }, { status: e instanceof HttpError ? e.status : 500 }); }
  };
}

const PY = pythonBin(store.REPO);
let pyState: { ok: boolean; detail: string } | null = null, checking = false;
/** Checked in the background: importing the scientific packages takes a moment and must not hold up the page. */
export function pythonState() {
  if (!pyState?.ok && !checking) {
    checking = true;
    execFile(PY, ["-c", "import sys, scipy, pandas, matplotlib, duckdb, statsmodels, arch; print(sys.version.split()[0])"], (e, out, err) => { checking = false; pyState = e ? { ok: false, detail: err.trim().split("\n").pop() || e.message } : { ok: true, detail: `Python ${out.trim()}` }; });
  }
  return pyState ?? { ok: true, detail: "Checking Python" };
}
/** Short synchronous research commands that print JSON. */
export const python = (args: string[]) => new Promise<unknown>((res, rej) => execFile(PY, ["-m", "polisim_research", ...args], { env: pythonEnv(store.REPO, store.home()), windowsHide: true, maxBuffer: 1 << 28, timeout: 120_000 }, (e, out, err) => {
  if (e) return rej(new HttpError(400, err.trim().split("\n").pop()?.replace(/^error: /, "") || e.message));
  try { res(JSON.parse(out)); } catch { res({ text: out }); }
}));

const alive = (pid?: number) => { try { process.kill(pid!, 0); return true; } catch { return false; } };
export function readJob(id: string): Job | null {
  try { const j = store.readJson<Job>(dir("jobs", `${id}.json`)); if (j.state === "running" && !alive(j.pid)) j.state = "interrupted"; if (j.state === "queued" && Date.now() - Date.parse(j.createdAt) > 20000) j.state = "failed"; return j; } catch { return null; }
}
export const listJobs = () => (existsSync(dir("jobs")) ? readdirSync(dir("jobs")).filter((f) => f.endsWith(".json")).map((f) => readJob(f.slice(0, -5))).filter((j) => j !== null).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 40) : []);
export const jobLog = (id: string) => { try { return readFileSync(dir("jobs", `${id}.log`), "utf8").slice(-20000); } catch { return ""; } };

const HEAVY = ["run", "verify", "calibrate", "calibrate2"];
export function startJob(kind: string, title: string, argv: string[], target: string | null): Job {
  const busy = HEAVY.includes(kind) && listJobs().find((j) => HEAVY.includes(j.kind) && (j.state === "running" || j.state === "queued"));
  if (busy) fail(409, `"${busy.title}" is still running. Simulations use all processor cores, so they run one at a time.`);
  const id = `${kind}-${Date.now().toString(36)}`, file = dir("jobs", `${id}.json`), log = dir("jobs", `${id}.log`);
  mkdirSync(dir("jobs"), { recursive: true });
  const job: Job = { id, kind, title, argv, target, log, state: "queued", createdAt: new Date().toISOString() };
  store.writeJson(file, job);
  spawn(process.execPath, [join(store.REPO, "cli/job.ts"), file], { detached: true, windowsHide: true, stdio: "ignore", env: { ...process.env, POLISIM_REPO: store.REPO, POLISIM_PYTHON: PY } }).unref();
  return job;
}
