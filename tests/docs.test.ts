import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { AGENT_TYPES } from "../core/config.ts";
import { AGENT_INFO, GROUP_PARAMS, MARKET_PARAMS, RISK_PARAMS } from "../core/paramDefs.ts";
import { METRICS } from "../core/metricDefs.ts";
import { preset, RULE_RECORDS, rulesAt } from "../core/presets.ts";
import { runSimulation } from "../core/sim.ts";

test("every numeric setting has a definition, and every definition a setting", () => {
  const cfg = preset("diverse") as unknown as Record<string, unknown>, has = (p: string) => p.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], cfg) !== undefined;
  const defs = [...Object.values(MARKET_PARAMS).flat(), ...RISK_PARAMS, ...Object.values(AGENT_INFO).flatMap((a) => a.params)].map((d) => d.path);
  for (const p of [...defs, ...GROUP_PARAMS.flatMap((g) => AGENT_TYPES.map((t) => `${g.path}.${t}`))]) assert.ok(has(p), `definition without a setting: ${p}`);
  for (const root of ["rules", "strategies", "risk", "fundamental"]) (function walk(o: unknown, p: string) { if (typeof o === "object" && o !== null && !Array.isArray(o)) for (const [k, v] of Object.entries(o)) walk(v, `${p}.${k}`); else if (typeof o === "number" && !p.startsWith("rules.settlement")) assert.ok(defs.includes(p), `setting without a definition: ${p}`); })(cfg[root], root);
});
test("every reported outcome has a definition", () => { for (const k of Object.keys(runSimulation(preset("diverse")).metrics)) assert.ok(METRICS[k.split(".")[0]], k); });
test("the data dictionary is up to date", () => { const r = spawnSync(process.execPath, ["scripts/dictionary.ts", "--check"], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); });
test("the rule table is up to date, versions do not overlap, and a date selects one settlement rule", () => {
  const r = spawnSync(process.execPath, ["scripts/rules.ts", "--check"], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr);
  for (const [d, x] of [["2022-08-26", /T\+3 open/], ["2022-08-29", /T\+2 afternoon/], ["2024-01-02", /before 13:00/], ["2026-12-22", /usable from 13:00/]] as const) { const s = rulesAt(d, "HOSE").filter((q) => q.id === "settlement"); assert.equal(s.length, 1, d); assert.match(s[0].label, x); }
  for (const q of RULE_RECORDS) { assert.ok(q.status !== "primary-text" || q.url, q.label); assert.ok(!q.from || !q.to || q.from <= q.to, q.label); }
  assert.equal(rulesAt("2012-06-01", "HOSE").find((q) => q.id === "band")!.label, "Daily price band 5%");
});
test("the published model status agrees with the stored evaluations", () => {
  const read = (f: string) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), "utf8")), s = read("research/model_status.json"), dir = "research/benchmarks/phase2", sel = read(`${dir}/selection.json`).selected;
  assert.equal(s.selected_model, sel); assert.equal(s.model_version, runSimulation(preset("tiny")).engineVersion);
  for (const e of s.evidence) assert.ok(existsSync(new URL(`../${e.file}`, import.meta.url)), e.file);
  const final = readdirSync(new URL(`../${dir}`, import.meta.url)).filter((f) => f.endsWith("-final.json")).map((f) => read(`${dir}/${f}`)); assert.ok(final.length);
  for (const f of final) { assert.equal(f.protocol.selected_model, sel); assert.equal(f.verdict.passed, f.tests[sel].joint_p >= f.protocol.criteria.joint_p_min); }
  if (final.some((f) => !f.verdict.passed)) { assert.equal(s.tone, "crit"); assert.match(s.verdict, /^Not validated/); }
  const led = readFileSync(new URL("../research/registry/ledger.jsonl", import.meta.url), "utf8").trim().split("\n").map((l) => JSON.parse(l)); for (const f of final) assert.equal(led.filter((e) => e.event === "evaluation" && e.window === f.protocol.window).length, 1, "each window is opened once");
});
