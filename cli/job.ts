/** Runs one CLI command for the interface and records its state on disk, so jobs survive a restart of the web server.
 *  Usage: node cli/job.ts <job.json>   (the file holds { argv }) */
import { spawn } from "node:child_process";
import { existsSync, openSync, rmSync } from "node:fs";
import { join } from "node:path";
import { killTree } from "../experiments/platform.ts";
import { readJson, REPO, writeJson } from "../experiments/store.ts";

const file = process.argv[2], job = readJson<Record<string, unknown> & { argv: string[]; log: string }>(file), log = openSync(job.log, "a");
const save = (o: object) => { Object.assign(job, o); writeJson(file, job); };
const child = spawn(process.execPath, [join(REPO, "cli/polisim.ts"), ...job.argv], { stdio: ["ignore", log, log], detached: process.platform !== "win32", windowsHide: true });
let cancelled = false;
save({ state: "running", pid: process.pid, startedAt: new Date().toISOString() });
const stop = () => { cancelled = true; try { killTree(child.pid!, true); } catch { /* already gone */ } };
process.on("SIGTERM", stop);
// The interface asks by creating a file, because a signal cannot be handled on Windows.
const flag = `${file}.cancel`, watch = setInterval(() => { if (existsSync(flag) && !cancelled) stop(); }, 300);
child.on("error", (e) => { clearInterval(watch); save({ state: "failed", error: e.message, endedAt: new Date().toISOString() }); });
child.on("close", (code) => { clearInterval(watch); rmSync(flag, { force: true }); save({ state: cancelled ? "cancelled" : code === 0 ? "completed" : "failed", exitCode: code, endedAt: new Date().toISOString() }); });
