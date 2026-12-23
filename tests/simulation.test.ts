import { test } from "node:test"; import assert from "node:assert/strict"; import { createHash } from "node:crypto";
import { preset, SETTLEMENT, PRESETS } from "../core/presets.ts"; import { Simulation, resultHash, runSimulation, type Command, type SimEvent } from "../core/sim.ts";
import { configHash, diffConfigs, validateConfig, withOverrides, type SimConfig } from "../core/config.ts"; import { MarketClock, settlementDue, tradingDates } from "../core/clock.ts";
import { Rng, keyed, STREAM } from "../core/rng.ts"; import { sha256, canonicalJson } from "../core/hash.ts"; import { makerQuotes } from "../core/agents.ts"; import { Recorder } from "../core/recorder.ts"; import { mean, std } from "../core/stats.ts"; import { METRICS } from "../core/metricDefs.ts";
import { readFileSync, readdirSync } from "node:fs";

test("sha256 matches Node's implementation, including block boundaries and Unicode", () => { for (const s of ["", "abc", "a".repeat(55), "a".repeat(56), "a".repeat(64), "Thị trường".repeat(50)]) assert.equal(sha256(s), createHash("sha256").update(s).digest("hex")); });
test("canonical JSON ignores key order", () => assert.equal(canonicalJson({ b: 1, a: [{ d: 1, c: 2 }] }), canonicalJson({ a: [{ c: 2, d: 1 }], b: 1 })));
test("RNG: golden values, moments, independence of keyed streams", () => {
  const g = keyed(1, 2, 3, 4); assert.deepEqual([g.uint32(), g.uint32(), g.uint32()], GOLDEN);
  const r = new Rng().key(9, 1), x = Array.from({ length: 50000 }, () => r.normal()); assert.ok(Math.abs(mean(x)) < 0.02 && Math.abs(std(x) - 1) < 0.02);
  const first = Array.from({ length: 20000 }, (_, i) => r.key(5, STREAM.DECISION, 10, i).uniform()); assert.ok(Math.abs(mean(first) - 0.5) < 0.01); // first draws across consecutive keys
  const bins = new Array(10).fill(0); first.forEach((u) => bins[Math.floor(u * 10)]++); assert.ok(bins.reduce((s, b) => s + (b - 2000) ** 2 / 2000, 0) < 27.9); // chi2(9) p=0.001
});
const GOLDEN: number[] = JSON.parse(readFileSync(new URL("./golden.json", import.meta.url), "utf8")).rng;
test("Fisher-Yates is uniform over permutations", () => { const r = new Rng().key(3, 1), c = new Map<string, number>(); for (let i = 0; i < 24000; i++) { const k = r.shuffle([0, 1, 2, 3], 4).join(""); c.set(k, (c.get(k) ?? 0) + 1); } assert.equal(c.size, 24); assert.ok([...c.values()].reduce((s, b) => s + (b - 1000) ** 2 / 1000, 0) < 49.7); });

test("REGRESSION D: identical inputs give identical scientific output; seeds matter", () => {
  for (const p of ["tiny", "diverse"]) assert.equal(resultHash(runSimulation(preset(p))), resultHash(runSimulation(preset(p))));
  assert.notEqual(runSimulation(preset("tiny")).eventDigest, runSimulation({ ...preset("tiny"), seed: 5 }).eventDigest);
});
test("golden digest for engine version (fails if scientific output changes without a version bump)", () => {
  const g = JSON.parse(readFileSync(new URL("./golden.json", import.meta.url), "utf8")), r = runSimulation(preset("tiny")); assert.equal(r.engineVersion, g.engineVersion); assert.equal(r.eventDigest, g.tinyDigest);
});
test("engine source uses no wall clock and no ambient randomness", () => { for (const f of readdirSync(new URL("../core/", import.meta.url))) { const src = readFileSync(new URL(`../core/${f}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ""); assert.ok(!/Math\.random|Date\.now|performance\.now|setTimeout|setInterval|new Date\(\)/.test(src), f); assert.ok(!/from "(react|node:)/.test(src), f); } });
test("stepping granularity does not affect results (animation speed independence) and pause/resume continues", () => {
  const a = new Simulation(preset("tiny"), { series: true }); let k = 0; while (!a.done) { for (let i = 0; i < 1 + (k % 7) && !a.done; i++) a.advance(); k++; void a.indexLevel; }
  assert.equal(resultHash(a.result()), resultHash(runSimulation(preset("tiny"))));
});
test("deterministic replay: the command log alone reproduces every event", () => {
  const cmds: Command[] = [], ev: SimEvent[] = [], ev2: SimEvent[] = [], cfg = withOverrides(preset("tiny"), { shocks: [{ day: 0, time: "10:00", kind: "liquidity", size: 0.8 }] });
  const a = runSimulation(cfg, { onCommand: (c) => cmds.push(c), onEvent: (e) => ev.push(e) }), b = runSimulation(cfg, { replay: cmds, onEvent: (e) => ev2.push(e) });
  assert.equal(a.eventDigest, b.eventDigest); assert.deepEqual(ev, ev2); assert.ok(ev.length > 1000);
});
test("REGRESSION A: settlement arms differ ONLY in the settlement rule", () => {
  const base = preset("vn-baseline"), t = withOverrides(base, { "rules.settlement": SETTLEMENT.T0 }); assert.ok(diffConfigs(base, t).every((d) => d.path.startsWith("rules.settlement."))); assert.equal(diffConfigs(base, t).length, 4);
  // No strategy may branch on settlement.
  assert.ok(!/settlement\b(?!Blocked)/.test(readFileSync(new URL("../core/agents.ts", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "").replace(/settlementBlocked/g, "")));
});
test("REGRESSION A: with slack balances, settlement alone changes nothing", () => {
  // If neither cash nor inventory ever binds, the settlement rule must be irrelevant to every trade.
  const slack = withOverrides(preset("tiny"), { "wealth.total": 1e13, "strategies.noise.orderNavFraction": 0.0005, "strategies.momentum.orderNavFraction": 0.0005, "strategies.fundamentalist.orderNavFraction": 0.0005, "strategies.marketMaker.quoteNavFraction": 0.0005, "rules.fees": { buyRate: 0, sellRate: 0, sellTaxRate: 0 } });
  const tr = (c: SimConfig) => { const x: SimEvent[] = []; const r = runSimulation(c, { onEvent: (e) => { if (e.k === "trade") x.push(e); } }); return { x, r }; };
  const a = tr(slack), b = tr(withOverrides(slack, { "rules.settlement": SETTLEMENT.T0 })); assert.equal(a.r.metrics.settlementBlockedEvents, 0); assert.ok(a.x.length > 50); assert.deepEqual(a.x, b.x);
});
test("common random numbers: fundamentals are identical across treatments", () => {
  const f = (s: keyof typeof SETTLEMENT) => { const x = new Simulation(withOverrides(preset("tiny"), { "rules.settlement": SETTLEMENT[s] }), { series: true }); x.run(); return x.series![0].fundamental; }; assert.deepEqual(f("T0"), f("T3_open"));
});
test("REGRESSION E: trading calendar and settlement dates skip weekends and holidays", () => {
  assert.deepEqual(tradingDates("2026-01-02", ["2026-01-05"], 3), ["2026-01-02", "2026-01-06", "2026-01-07"]);
  const c = new MarketClock(preset("vn-baseline")); assert.equal(c.stepsPerDay, 15 + 135 + 90 + 15); assert.equal(c.timestamp(0), "2026-01-05T09:00:00"); assert.equal(c.timestamp(150), "2026-01-05T13:00:00"); assert.equal(c.timestamp(255 * 5), "2026-01-12T09:00:00");
  assert.deepEqual(settlementDue(SETTLEMENT.T2_1300.securities, 3), [5, 46800]);
});
test("horizon is explicit: halving the step doubles steps, not days", () => { const a = new MarketClock(preset("tiny")), b = new MarketClock({ ...preset("tiny"), stepSeconds: 30 }); assert.equal(b.totalSteps, 2 * a.totalSteps); assert.deepEqual(a.dates, b.dates); });
test("trades stay inside the daily price band", () => { const c = withOverrides(preset("tiny"), { "rules.priceBandPct": 1, "universe.securities": [{ ...preset("tiny").universe.securities[0], dailyVol: 0.05 }] }), s = new Simulation(c); let ref = 24000, n = 0; while (!s.done) { if (s.clock.sod(s.step) === 0) ref = s.ex.lastPrice[0]; s.advance(); const p = s.ex.lastPrice[0]; assert.ok(p >= ref * 0.99 - 1e-6 && p <= ref * 1.01 + 1e-6); n++; } assert.ok(n > 0); });
test("REGRESSION G: upward spikes are not flash crashes", () => {
  const up = [100, 100, 104, 100, 100, 100, 100], fall = [100, 100, 95, 99, 99, 99], drop = [100, 100, 95, 95, 95, 95];
  assert.deepEqual(Recorder.jumps([100, 100, 104, 104, 104], [0], 6, 0.03), { down: 0, up: 1, flash: 0 }); assert.equal(Recorder.jumps(up, [0], 6, 0.03).up, 1);
  assert.deepEqual(Recorder.jumps(fall, [0], 6, 0.03), { down: 1, up: 0, flash: 1 }); assert.deepEqual(Recorder.jumps(drop, [0], 6, 0.03), { down: 1, up: 0, flash: 0 });
});
test("halts and circuit breaker trigger and block orders", () => {
  const ev: SimEvent[] = []; const c = withOverrides(preset("vn-baseline"), { "rules.volatilityHalt": { enabled: true, movePct: 1.5, windowMinutes: 10, haltMinutes: 5 }, "calendar.tradingDays": 2, shocks: [{ day: 0, time: "10:00", kind: "fundamental", size: -0.06 }] });
  const r = runSimulation(c, { onEvent: (e) => ev.push(e) }); const h = ev.filter((e) => e.k === "halt"); assert.ok(h.length > 0 && r.metrics.halts === h.length);
  for (const x of h) if (x.k === "halt") assert.ok(!ev.some((e) => e.k === "trade" && e.s === x.s && e.t > x.t && e.t < x.until));
});
test("market-maker quotes: skew against inventory, widen with volatility and risk aversion", () => {
  const f = makerQuotes(400, 0, 1, 0.05, 0.7, 30); assert.equal(f.reservation, 400); assert.ok(Math.abs(f.halfSpread - (0.75 + Math.log(1 + 0.05 / 0.7) / 0.05)) < 1e-12);
  assert.ok(makerQuotes(400, 2, 1, 0.05, 0.7, 30).reservation < 400); assert.ok(makerQuotes(400, 0, 2, 0.05, 0.7, 30).halfSpread > f.halfSpread);
});
test("each strategy in isolation (with noise and makers) runs, trades and conserves", () => {
  for (const t of ["fundamentalist", "momentum", "liquidityConstrained", "institutional", "volSensitiveMaker", "riskTarget", "passiveIndex"] as const) {
    const c = withOverrides(preset("vn-baseline"), { "population.fundamentalist": 0, "population.momentum": 0, "population.noise": 60, "population.marketMaker": 6, [`population.${t}`]: 30, "calendar.tradingDays": 3 });
    const r = runSimulation(c); assert.deepEqual(r.accountingViolations, []); assert.ok(r.distribution.groups.find((g) => g.type === t)!.volume > 0, `${t} never traded`);
  }
});
test("configuration validation: lists all problems, rejects unknown paths and unlabelled data", () => {
  for (const p of Object.keys(PRESETS)) assert.deepEqual(validateConfig(preset(p)), []);
  const bad = preset("tiny"); bad.rules.lotSize = -1; bad.stepSeconds = 7.5; bad.universe.securities[0].initialPrice = 24010; bad.universe.status = "validated"; assert.ok(validateConfig(bad).length >= 4);
  assert.throws(() => withOverrides(preset("tiny"), { "rules.settlment": 1 }), /unknown config path/); assert.throws(() => runSimulation(bad), /Invalid configuration/);
  assert.equal(configHash(preset("tiny")), configHash({ ...preset("tiny"), seed: 9, name: "x" })); assert.equal(validateConfig({} as SimConfig).length > 0, true);
});
test("every reported metric has a definition and unit", () => { const r = runSimulation(preset("diverse")); for (const k of [...Object.keys(r.metrics), ...Object.keys(r.perSecurity[0].metrics)]) assert.ok(METRICS[k.split(".")[0]], `no definition for ${k}`); });
