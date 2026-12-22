import { test, before } from "node:test"; import assert from "node:assert/strict"; import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path"; import { execFileSync, spawnSync } from "node:child_process";
import { buildPlan, flattenTree, type ExperimentSpec } from "../experiments/design.ts"; import { runExperiment, runPool, verifyExperiment } from "../experiments/run.ts"; import * as store from "../experiments/store.ts"; import { BENCHMARKS } from "../experiments/benchmark-study.ts"; import { SETTLEMENT, preset } from "../core/presets.ts";
before(() => { process.env.POLISIM_HOME = mkdtempSync(join(tmpdir(), "polisim-")); });
const spec = (o: Partial<ExperimentSpec> = {}): ExperimentSpec => ({ schema: "polisim.experiment/1", slug: "t", title: "t", hypothesis: "H", kind: "controlled", base: { preset: "tiny" }, control: { label: "T+2", set: {} }, treatments: [{ label: "T+0", set: { "rules.settlement": SETTLEMENT.T0 } }], treatmentVariables: ["rules.settlement"], factors: [], replications: 4, masterSeed: 1, commonRandomNumbers: true, primaryOutcomes: ["quotedSpreadBps"], ...o });

test("a confounded 'controlled' experiment is refused, a declared bundle is allowed", () => {
  const treatments = [{ label: "T+0", set: { "rules.settlement": SETTLEMENT.T0, "participation.noise": 0.06 } }];
  assert.throws(() => buildPlan(spec({ treatments })), /CONFOUNDED.*participation\.noise/); assert.ok(buildPlan(spec({ treatments, kind: "behavioural" })));
});
test("benchmark designs are valid; settlement-only touches only settlement", () => { for (const b of Object.values(BENCHMARKS)) assert.ok(buildPlan({ ...b, replications: 1 }).runs.length); assert.ok(buildPlan(BENCHMARKS["settlement-only"]).differences.every((d) => d.path.startsWith("rules.settlement"))); });
test("fractional factorial 2^(7-3) is balanced and orthogonal", () => { const c = buildPlan({ ...BENCHMARKS["settlement-interactions"], replications: 1 }).cells.map((x) => x.coded.map((v) => (v ? 1 : -1))); assert.equal(c.length, 16); for (let i = 0; i < 7; i++) { assert.equal(c.reduce((s, r) => s + r[i], 0), 0); for (let j = 0; j < i; j++) assert.equal(c.reduce((s, r) => s + r[i] * r[j], 0), 0); } });
test("full factorial grid and scenario tree enumerate every combination", () => {
  const f = [{ name: "a", levels: [{ label: "1", set: {} }, { label: "2", set: { "rules.lotSize": 200 } }] }, { name: "b", levels: [1, 2, 3].map((x) => ({ label: `${x}`, set: { "participation.noise": x / 100 } })) }];
  assert.equal(buildPlan(spec({ factors: f })).runs.length, 6 * 2 * 4); assert.deepEqual(flattenTree({ label: "root", children: [{ label: "x", children: [{ label: "y" }, { label: "z" }] }, { label: "w" }] }).levels.map((l) => l.label), ["x > y", "x > z", "w"]);
});
test("seeds: paired under CRN, all distinct otherwise", () => { const a = buildPlan(spec()).runs, b = buildPlan(spec({ commonRandomNumbers: false })).runs; assert.equal(new Set(a.map((r) => r.seed)).size, 4); assert.equal(new Set(b.map((r) => r.seed)).size, 8); });
test("REGRESSION G: experiment ids separate any two different designs", () => { const ids = [spec(), spec({ masterSeed: 2 }), spec({ replications: 5 }), spec({ hypothesis: "other" }), spec({ base: { preset: "tiny", set: { "rules.lotSize": 200 } } })].map((s) => buildPlan(s).experimentId); assert.equal(new Set(ids).size, 5); });
test("specification errors are explicit", () => { assert.throws(() => buildPlan(spec({ hypothesis: "" })), /hypothesis/); assert.throws(() => buildPlan(spec({ primaryOutcomes: ["nope"] })), /not a defined metric/); assert.throws(() => buildPlan(spec({ treatments: [{ label: "x", set: {} }] })), /identical to the control/); });

test("run, persist, resume, verify; serial and parallel agree", async () => {
  const s = spec({ slug: "resume" }), p = await runExperiment(s, { workers: 2, maxRuns: 3 }); assert.equal(p.status.state, "cancelled"); assert.equal(p.status.completed, 3);
  const id = p.plan.experimentId, first = store.readRun(id, p.plan.runs[0].runId)!;
  const q = await runExperiment(s, { workers: 1 }); assert.equal(q.status.state, "completed"); assert.equal(q.status.completed, 8);
  assert.equal(store.readRun(id, p.plan.runs[0].runId)!.started_at, first.started_at, "finished runs are not repeated");
  for (const k of ["experiment_id", "run_id", "hypothesis", "model_version", "git_commit", "dataset_id", "dataset_checksum", "random_seed", "configuration", "treatment_variables", "control_variables", "simulation_horizon", "execution_status", "runtime_ms", "output_locations", "validation_status"]) assert.ok(k in first, k);
  const v = await verifyExperiment(id); assert.deepEqual(v, { checked: 8, mismatches: [], missing: [], specMatches: true });
  assert.equal(readFileSync(join(store.expDir(id), "tables/runs.csv"), "utf8").trim().split("\n").length, 9);
});
test("failure recovery: a corrupt run file is detected by verify and repaired by re-running", async () => {
  const s = spec({ slug: "corrupt", replications: 2 }), { plan } = await runExperiment(s), f = store.runPath(plan.experimentId, plan.runs[1].runId);
  writeFileSync(f, "{ truncated"); assert.deepEqual((await verifyExperiment(plan.experimentId)).missing, [plan.runs[1].runId]);
  await runExperiment(s); assert.deepEqual((await verifyExperiment(plan.experimentId)).missing, []);
  const r = store.readRun(plan.experimentId, plan.runs[0].runId)!; store.writeJson(store.runPath(plan.experimentId, plan.runs[0].runId), { ...r, result_hash: "tampered" }); assert.deepEqual((await verifyExperiment(plan.experimentId)).mismatches, [plan.runs[0].runId]);
});
test("one failing run does not stop the batch", async () => { const bad = { ...preset("tiny"), stepSeconds: -1 }, out: boolean[] = []; await runPool([preset("tiny"), bad, preset("tiny")], 2, (r) => { out[r.index] = !r.error; }); assert.deepEqual(out, [true, false, true]); });
test("cancel file stops a batch cleanly and it can resume; concurrent runs are locked out", async () => {
  const s = spec({ slug: "cancel", replications: 60 }), id = buildPlan(s).experimentId; let sent = false, locked = "";
  const p = runExperiment(s, { workers: 1, onProgress: (st) => { if (st.completed && !sent) { sent = true; runExperiment(s).catch((e) => { locked = e.message; }); store.writeAtomic(join(store.expDir(id), "cancel"), ""); } } });
  const { status } = await p; assert.equal(status.state, "cancelled"); assert.ok(status.completed < status.total); assert.match(locked, /already running/); assert.ok(!existsSync(join(store.expDir(id), "lock")));
});
test("CLI: simulate with log, then replay matches; invalid input gives a clear error", () => {
  const cli = join(store.REPO, "cli/polisim.ts"), log = join(store.home(), "x.ndjson"); execFileSync("node", [cli, "simulate", "tiny", "--seed", "7", "--log", log]);
  assert.match(execFileSync("node", [cli, "replay", log], { encoding: "utf8" }), /^MATCH/);
  writeFileSync(log, readFileSync(log, "utf8").replace(/"q":\d+00/, '"q":9900')); assert.equal(spawnSync("node", [cli, "replay", log]).status, 1);
  const r = spawnSync("node", [cli, "simulate", "tiny", "--set", "rules.lotsize=5"], { encoding: "utf8" }); assert.equal(r.status, 1); assert.match(r.stderr, /unknown config path "rules.lotsize"/);
});

import { stateHash, warmState } from "../core/sim.ts";
test("a common warm-up gives every arm the market state of the control rule; own warm-up does not", async () => {
  const maker = { volatilityWidening: 1, adverseSelectionWeight: 1, inventoryLimit: 5, lossLimit: 0, lossHalfLifeDays: 5, pauseDays: 1, minCapital: 0 }, treatments = [{ label: "T+0", set: { "rules.settlement": SETTLEMENT.T0 } }, { label: "T+0 and maker", set: { "rules.settlement": SETTLEMENT.T0, maker } }];
  const states = (state: "common" | "own") => buildPlan(spec({ slug: "warm", treatments, treatmentVariables: ["rules.settlement", "maker"], warmup: { days: 4, state }, replications: 1 })).runs.map((r) => stateHash(warmState(r.config)));
  assert.equal(new Set(states("common")).size, 1); assert.ok(new Set(states("own")).size > 1);
  assert.throws(() => buildPlan(spec({ warmup: { days: 0, state: "common" } })), /warmup/);
  const { plan, status } = await runExperiment(spec({ slug: "warm-run", warmup: { days: 3, state: "common" }, replications: 3 }), { workers: 2 }); assert.equal(status.state, "completed");
  const v = await verifyExperiment(plan.experimentId); assert.deepEqual([v.checked, v.mismatches.length], [6, 0]);
});
