#!/usr/bin/env node
/** Install, check, start and stop PoliSim on Windows, macOS and Linux. Used by PoliSim.cmd and polisim.sh. Needs only Node.js. */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { killTree, pythonBin, pythonEnv, venvPython, WINDOWS } from "../experiments/platform.ts";
import { home, REPO, readJson } from "../experiments/store.ts";

const [cmd = "help", ...args] = process.argv.slice(2), NEXT = join(REPO, "node_modules/next/dist/bin/next"), PID = () => join(home(), "server.json");
const sh = (bin: string, a: string[], env = process.env) => { const r = spawnSync(bin, a, { cwd: REPO, stdio: "inherit", env }); if (r.error) throw new Error(`cannot start ${bin}: ${r.error.message}`); if (r.status) throw new Error(`${bin} ${a.slice(0, 3).join(" ")} ended with code ${r.status}`); };
const out = (bin: string, a: string[]) => { const r = spawnSync(bin, a, { cwd: REPO, encoding: "utf8", env: pythonEnv(REPO, home()), windowsHide: true }); return { ok: !r.error && r.status === 0, text: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim() || r.error?.message || "" }; };
const PACKAGES = "import numpy, scipy, pandas, statsmodels, arch, duckdb, pyarrow, matplotlib, sys; print(sys.version.split()[0])";
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const free = (port: number) => new Promise<boolean>((r) => { const s = createServer().once("error", () => r(false)).listen(port, "127.0.0.1", () => s.close(() => r(true))); });

/** Every requirement with what was found and what to do about it. */
export function check() {
  const [a, b] = process.versions.node.split(".").map(Number), py = out(pythonBin(REPO), ["-c", "import sys; print('%d.%d' % sys.version_info[:2])"]), [p, q] = py.text.split(".").map(Number), pk = py.ok ? out(pythonBin(REPO), ["-c", PACKAGES]) : py;
  let writable = true; try { mkdirSync(home(), { recursive: true }); const f = join(home(), `.write-test-${process.pid}`); writeFileSync(f, ""); rmSync(f); } catch { writable = false; }
  return [
    { name: "Node.js 22.18 or newer", ok: a > 22 || (a === 22 && b >= 18), found: process.versions.node, fix: "Install the current LTS version from https://nodejs.org" },
    { name: "Program packages (node_modules)", ok: existsSync(NEXT), found: existsSync(NEXT) ? "installed" : "missing", fix: "node cli/app.ts setup" },
    { name: "Python 3.11 or newer", ok: py.ok && (p > 3 || (p === 3 && q >= 11)), found: py.ok ? py.text : "not found", fix: `Install it from https://www.python.org${WINDOWS ? ' and tick "Add python.exe to PATH"' : ""}` },
    { name: "Python packages", ok: pk.ok, found: pk.ok ? "installed" : (pk.text.split("\n").pop() ?? ""), fix: "node cli/app.ts setup" },
    { name: "Application built", ok: existsSync(join(REPO, ".next/BUILD_ID")), found: existsSync(join(REPO, ".next/BUILD_ID")) ? "yes" : "no", fix: "node cli/app.ts setup" },
    { name: "Workspace can be written", ok: writable, found: home(), fix: "Choose another folder with POLISIM_HOME" },
  ];
}
function doctor() {
  const c = check(); for (const x of c) console.log(`${x.ok ? "ok     " : "PROBLEM"}  ${x.name}: ${x.found}${x.ok ? "" : `\n         -> ${x.fix}`}`);
  return c.every((x) => x.ok);
}
function setup() {
  const c = check(); if (!c[0].ok) throw new Error(`Node.js ${process.versions.node} is too old. ${c[0].fix}`);
  // npm is a .cmd file on Windows, which can only be started through the shell. The arguments are constants.
  if (!c[1].ok) { console.log("Installing program packages ..."); const r = spawnSync("npm ci", { cwd: REPO, stdio: "inherit", shell: true }); if (r.status) throw new Error("npm ci failed; see the messages above"); }
  if (!check()[3].ok) {
    if (!c[2].ok) throw new Error(`Python: ${c[2].found}. ${c[2].fix}`);
    if (process.env.POLISIM_PYTHON) throw new Error("POLISIM_PYTHON is set, but that Python lacks packages. Install research/requirements.txt there, or unset it.");
    console.log("Installing Python packages into .venv ...");
    if (!existsSync(venvPython(REPO))) sh(pythonBin(REPO), ["-m", "venv", ".venv"]);
    sh(venvPython(REPO), ["-m", "pip", "install", "--disable-pip-version-check", "-q", "-r", "research/requirements.txt"]);
  }
  console.log("Building the application ..."); sh(process.execPath, [NEXT, "build"]);
  if (!doctor()) throw new Error("setup finished with problems, listed above");
}
const running = () => { try { const s = readJson<{ pid: number; port: number }>(PID()); return alive(s.pid) ? s : null; } catch { return null; } };
async function start() {
  if (check().slice(0, 5).some((x) => !x.ok)) { console.log("Something is missing. Installing it now; this needs the internet and takes a few minutes."); setup(); }
  const old = running(); if (old) { console.log(`PoliSim already runs at http://localhost:${old.port}`); return; }
  const want = args.includes("--port") ? Number(args[args.indexOf("--port") + 1]) : 3000; let port = want;
  while (!(await free(port))) if (++port > want + 20) throw new Error(`no free port from ${want} to ${port}`);
  const server = spawn(process.execPath, [NEXT, "start", "-H", "127.0.0.1", "-p", String(port)], { cwd: REPO, stdio: "inherit", env: process.env });
  mkdirSync(home(), { recursive: true }); writeFileSync(PID(), JSON.stringify({ pid: process.pid, port }));
  const end = () => { rmSync(PID(), { force: true }); if (server.exitCode === null) server.kill(); };
  for (const s of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(s, end); process.on("exit", end);
  server.on("exit", (c) => { rmSync(PID(), { force: true }); process.exit(c ?? 0); });
  const url = `http://localhost:${port}`;
  for (let i = 0; i < 120; i++) { try { await fetch(url); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
  console.log(`\nPoliSim runs at ${url}\nClose this window or press Ctrl-C to stop it. Experiments that are running continue and are found again at the next start.`);
  if (!args.includes("--no-browser")) spawn(WINDOWS ? "explorer" : process.platform === "darwin" ? "open" : "xdg-open", [url], { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}
function stop() { const s = running(); if (!s) return console.log("PoliSim is not running"); killTree(s.pid); rmSync(PID(), { force: true }); console.log("PoliSim stopped"); }

try {
  if (cmd === "doctor") process.exitCode = doctor() ? 0 : 1;
  else if (cmd === "setup") setup();
  else if (cmd === "start") await start();
  else if (cmd === "stop") stop();
  else if (cmd === "pytest") sh(pythonBin(REPO), ["-m", "pytest", "-q", "research/tests", ...args], pythonEnv(REPO, home()));
  else console.log("node cli/app.ts <doctor | setup | start [--port n] [--no-browser] | stop | pytest>");
} catch (e) { console.error(`error: ${(e as Error).message}`); process.exitCode = 1; }
