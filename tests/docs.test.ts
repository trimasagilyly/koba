import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { AGENT_TYPES } from "../core/config.ts";
import { AGENT_INFO, GROUP_PARAMS, MARKET_PARAMS, RISK_PARAMS } from "../core/paramDefs.ts";
import { METRICS } from "../core/metricDefs.ts";
import { preset } from "../core/presets.ts";
import { runSimulation } from "../core/sim.ts";

test("every numeric setting has a definition, and every definition a setting", () => {
  const cfg = preset("diverse") as unknown as Record<string, unknown>, has = (p: string) => p.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], cfg) !== undefined;
  const defs = [...Object.values(MARKET_PARAMS).flat(), ...RISK_PARAMS, ...Object.values(AGENT_INFO).flatMap((a) => a.params)].map((d) => d.path);
  for (const p of [...defs, ...GROUP_PARAMS.flatMap((g) => AGENT_TYPES.map((t) => `${g.path}.${t}`))]) assert.ok(has(p), `definition without a setting: ${p}`);
  for (const root of ["rules", "strategies", "risk", "fundamental"]) (function walk(o: unknown, p: string) { if (typeof o === "object" && o !== null && !Array.isArray(o)) for (const [k, v] of Object.entries(o)) walk(v, `${p}.${k}`); else if (typeof o === "number" && !p.startsWith("rules.settlement")) assert.ok(defs.includes(p), `setting without a definition: ${p}`); })(cfg[root], root);
});
test("every reported outcome has a definition", () => { for (const k of Object.keys(runSimulation(preset("diverse")).metrics)) assert.ok(METRICS[k.split(".")[0]], k); });
test("the data dictionary is up to date", () => { const r = spawnSync(process.execPath, ["scripts/dictionary.ts", "--check"], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); });
