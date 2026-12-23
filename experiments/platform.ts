/** Everything that differs between Windows, macOS and Linux, in one place. */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, renameSync } from "node:fs";
import { join } from "node:path";

export const WINDOWS = process.platform === "win32";
export const venvPython = (repo: string, win = WINDOWS) => (win ? join(repo, ".venv", "Scripts", "python.exe") : join(repo, ".venv", "bin", "python"));
/** Order: POLISIM_PYTHON, the project's .venv, then the system command (Windows installs `python`, not `python3`). */
export const pythonBin = (repo: string) => process.env.POLISIM_PYTHON || (existsSync(venvPython(repo)) ? venvPython(repo) : WINDOWS ? "python" : "python3");
/** PYTHONUTF8: Windows would otherwise read and print in the local code page and break Vietnamese text. */
export const pythonEnv = (repo: string, home: string) => ({ ...process.env, PYTHONPATH: join(repo, "research"), PYTHONUTF8: "1", POLISIM_HOME: home });

const pause = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
/** Windows refuses to replace a file that another program (virus scanner, indexer, a reader) has open, and to open one that is being replaced. Both are brief, so try again. */
function whileLocked<T>(act: () => T): T {
  for (let i = 0; ; i++) {
    try { return act(); } catch (e) { if (i >= 9 || !["EPERM", "EACCES", "EBUSY"].includes((e as NodeJS.ErrnoException).code ?? "")) throw e; pause(20 * (i + 1)); }
  }
}
export const replaceFile = (from: string, to: string, rename: (a: string, b: string) => void = renameSync) => whileLocked(() => rename(from, to));
export const readText = (path: string, read: (p: string) => string = (p) => readFileSync(p, "utf8")) => whileLocked(() => read(path));
/** Ends a process and what it started. Windows has no process groups or SIGTERM handlers: taskkill ends the tree at once. */
export function killTree(pid: number, group = false) {
  if (WINDOWS) spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true });
  else process.kill(group ? -pid : pid, "SIGTERM");
}
