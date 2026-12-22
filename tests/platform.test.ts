import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readText, replaceFile, venvPython } from "../experiments/platform.ts";
import { REPO } from "../experiments/store.ts";

const tmp = () => mkdtempSync(join(tmpdir(), "polisim ü thử-")); // a space and non-ASCII letters, as in many Windows user names
const wait = async (f: () => boolean, ms = 30000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error("timed out"); await new Promise((r) => setTimeout(r, 100)); } };

test("the virtual environment is found under its Windows and its Unix name", () => {
  assert.match(venvPython("X", true), /Scripts.python\.exe$/); assert.match(venvPython("X", false), /bin.python$/);
});
test("replacing or reading a file that is briefly locked is retried; other errors are not hidden", () => {
  let n = 0; const locked = (k: number, code: string) => () => { if (n++ < k) throw Object.assign(new Error(code), { code }); };
  replaceFile("a", "b", locked(3, "EPERM")); assert.equal(n, 4);
  n = 0; assert.equal(readText("a", () => { locked(2, "EBUSY")(); return "x"; }), "x"); assert.equal(n, 3); n = 0; assert.throws(() => readText("a", () => { locked(1, "ENOENT")(); return "x"; }), /ENOENT/);
  n = 0; assert.throws(() => replaceFile("a", "b", locked(1, "ENOENT")), /ENOENT/); assert.equal(n, 1);
});
test("simulation works from a path with spaces and non-ASCII letters", () => {
  const out = join(tmp(), "kết quả.json"), r = spawnSync(process.execPath, [join(REPO, "cli/polisim.ts"), "simulate", "tiny", "--out", out], { cwd: tmpdir(), encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr); assert.ok(JSON.parse(readFileSync(out, "utf8")).eventDigest);
});
test("a failed job is recorded with its message, and a running job can be cancelled through a file", async () => {
  const d = tmp(), job = (name: string, argv: string[]) => { const f = join(d, `${name}.json`); writeFileSync(f, JSON.stringify({ id: name, argv, log: join(d, `${name}.log`), state: "queued" })); spawn(process.execPath, [join(REPO, "cli/job.ts"), f], { stdio: "ignore", env: { ...process.env, POLISIM_HOME: d } }); return () => JSON.parse(readFileSync(f, "utf8")); };
  const bad = job("bad", ["simulate", "no-such-preset"]); await wait(() => bad().state === "failed"); assert.match(readFileSync(join(d, "bad.log"), "utf8"), /error: /);
  const long = job("long", ["simulate", "vn-baseline", "--set", "calendar.tradingDays=5000"]); await wait(() => long().state === "running"); writeFileSync(join(d, "long.json.cancel"), "");
  await wait(() => long().state === "cancelled"); assert.ok(!existsSync(join(d, "long.json.cancel")));
});
test("start finds a free port, answers, and stop ends the server", { skip: !existsSync(join(REPO, ".next/BUILD_ID")) || spawnSync(process.execPath, [join(REPO, "cli/app.ts"), "doctor"]).status !== 0 ? "application not built" : false }, async () => {
  const home = tmp(), busy = createServer(); await new Promise<void>((r) => busy.listen(0, "127.0.0.1", r)); const port = (busy.address() as { port: number }).port, env = { ...process.env, POLISIM_HOME: home };
  const p = spawn(process.execPath, [join(REPO, "cli/app.ts"), "start", "--no-browser", "--port", String(port)], { env, stdio: "ignore" });
  try {
    await wait(() => existsSync(join(home, "server.json"))); const used = JSON.parse(readFileSync(join(home, "server.json"), "utf8")).port; assert.notEqual(used, port);
    let s = null; for (let i = 0; i < 100 && !s; i++) { s = await fetch(`http://127.0.0.1:${used}/api/state`).catch(() => null); if (!s) await new Promise((r) => setTimeout(r, 200)); } assert.equal(s?.status, 200);
    assert.equal(spawnSync(process.execPath, [join(REPO, "cli/app.ts"), "stop"], { env, encoding: "utf8" }).stdout.trim(), "PoliSim stopped");
    await wait(() => p.exitCode !== null || p.signalCode !== null, 10000); await assert.rejects(fetch(`http://127.0.0.1:${used}/api/state`));
  } finally { p.kill(); busy.close(); }
});
