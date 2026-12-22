/** Runs one CLI command for the interface and records its state on disk, so jobs survive a restart of the web server.
 *  Usage: node cli/job.ts <job.json>   (the file holds { argv }) */
import { spawn } from "node:child_process";
import { openSync } from "node:fs";
import { join } from "node:path";
import { readJson, REPO, writeJson } from "../experiments/store.ts";

const file = process.argv[2], job = readJson<Record<string, unknown> & { argv: string[]; log: string }>(file), log = openSync(job.log, "a");
const save = (o: object) => { Object.assign(job, o); writeJson(file, job); };
const child = spawn(process.execPath, [join(REPO, "cli/polisim.ts"), ...job.argv], { stdio: ["ignore", log, log], detached: true });
let cancelled = false;
save({ state: "running", pid: process.pid, startedAt: new Date().toISOString() });
process.on("SIGTERM", () => { cancelled = true; try { process.kill(-child.pid!, "SIGTERM"); } catch { /* already gone */ } });
child.on("close", (code) => save({ state: cancelled ? "cancelled" : code === 0 ? "completed" : "failed", exitCode: code, endedAt: new Date().toISOString() }));
