/** Everything that differs between Windows, macOS and Linux, in one place. */
import { spawnSync } from "node:child_process";
import { existsSync, renameSync } from "node:fs";
import { join } from "node:path";

export const WINDOWS = process.platform === "win32";
export const venvPython = (repo: string, win = WINDOWS) => (win ? join(repo, ".venv", "Scripts", "python.exe") : join(repo, ".venv", "bin", "python"));
/** Order: POLISIM_PYTHON, the project's .venv, then the system command (Windows installs `python`, not `python3`). */
export const pythonBin = (repo: string) => process.env.POLISIM_PYTHON || (existsSync(venvPython(repo)) ? venvPython(repo) : WINDOWS ? "python" : "python3");
/** PYTHONUTF8: Windows would otherwise read and print in the local code page and break Vietnamese text. */
export const pythonEnv = (repo: string, home: string) => ({ ...process.env, PYTHONPATH: join(repo, "research"), PYTHONUTF8: "1", POLISIM_HOME: home });

const pause = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
/** Windows refuses to replace a file while another program (virus scanner, indexer, a reader) has it open. That is brief, so try again. */
export function replaceFile(from: string, to: string, rename: (a: string, b: string) => void = renameSync) {
  for (let i = 0; ; i++) {
    try { return rename(from, to); } catch (e) { if (i >= 9 || !["EPERM", "EACCES", "EBUSY"].includes((e as NodeJS.ErrnoException).code ?? "")) throw e; pause(20 * (i + 1)); }
  }
}
/** Ends a process and what it started. Windows has no process groups or SIGTERM handlers: taskkill ends the tree at once. */
export function killTree(pid: number, group = false) {
  if (WINDOWS) spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true });
  else process.kill(group ? -pid : pid, "SIGTERM");
}
