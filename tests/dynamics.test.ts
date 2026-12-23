import assert from "node:assert/strict";
import { test } from "node:test";
import { validateConfig, withOverrides, type SimConfig } from "../core/config.ts";
import { Dynamics } from "../core/dynamics.ts";
import { preset } from "../core/presets.ts";
import { runSimulation, resultHash, Simulation, stateHash, warmConfig, warmState, type SimEvent } from "../core/sim.ts";
import { acf, mean } from "../core/stats.ts";

const on = (set: Record<string, unknown>, base: SimConfig = preset("tiny")) => withOverrides(base, set);
const MAKER = { volatilityWidening: 0, adverseSelectionWeight: 0, inventoryLimit: 0, lossLimit: 0, lossHalfLifeDays: 5, pauseDays: 3, minCapital: 0 };
/** The variance process alone, without a market. */
const path = (volatility: object, n: number, seed = 7) => { const d = new Dynamics(on({ "fundamental.volatility": volatility, seed }), Uint8Array.of(0)); return Array.from({ length: n }, (_, t) => { d.openDay(t); return d.varMultiple; }); };

test("volatility processes: mean variance is unchanged and persistence is as configured", () => {
  const sv = path({ kind: "logsv", logVarianceStd: 0.8, persistence: 0.9 }, 60000);
  assert.ok(Math.abs(mean(sv) - 1) < 0.05, `logsv mean ${mean(sv)}`); assert.ok(Math.abs(acf(sv.map(Math.log), 1) - 0.9) < 0.01);
  const rg = path({ kind: "regime", highMultiple: 9, highShare: 0.2, persistence: 0.95 }, 60000), hi = Math.max(...rg), lo = Math.min(...rg);
  assert.ok(Math.abs(hi / lo - 9) < 1e-9 && Math.abs(mean(rg) - 1) < 0.08 && Math.abs(mean(rg.map((x) => Number(x === hi))) - 0.2) < 0.025); assert.ok(Math.abs(acf(rg, 1) - 0.95) < 0.01);
});
test("GARCH variance follows its recursion on realised news", () => {
  const d = new Dynamics(on({ "fundamental.volatility": { kind: "garch", alpha: 0.1, beta: 0.85 } }), Uint8Array.of(0)); let h = 1;
  d.openDay(0); assert.equal(d.varMultiple, 1);
  for (const [i, z2] of [4, 0.2, 1, 9].entries()) { d.addInnovations(z2); d.openDay(i + 1); h = 0.05 + 0.1 * z2 + 0.85 * h; assert.ok(Math.abs(d.varMultiple - h) < 1e-12); }
});
test("news reaches the fundamental with the configured variance", () => {
  const r = runSimulation(on({ "calendar.tradingDays": 500, stepSeconds: 900, "fundamental.volatility": { kind: "garch", alpha: 0.1, beta: 0.8 }, diagnostics: true, population: { ...preset("tiny").population, fundamentalist: 0, momentum: 0, noise: 1, marketMaker: 1 } })), sym = r.diagnostics!.daily.filter((d) => d.symbol === r.daily[0].symbol);
  const f = sym.map((d) => Math.log(d.fundamental)), z = sym.slice(1).map((d, i) => (f[i + 1] - f[i]) / Math.sqrt(d.varMultiple)), v = preset("tiny").universe.securities[0].dailyVol;
  assert.ok(Math.abs(Math.sqrt(mean(z.map((x) => x * x))) / v - 1) < 0.1);
});
test("invalid mechanism settings are refused", () => {
  const bad = (set: Record<string, unknown>, re: RegExp) => assert.match(validateConfig(on(set)).join("\n"), re);
  bad({ "fundamental.volatility": { kind: "garch", alpha: 0.2, beta: 0.85 } }, /stationarity/); bad({ "fundamental.volatility": { kind: "logsv", logVarianceStd: 1, persistence: 1 } }, /persistence/); bad({ "fundamental.volatility": { kind: "magic" } }, /kind/);
  bad({ attention: { elasticity: 1, halfLifeDays: 20, baselineHalfLifeDays: 5, maxMultiple: 3 } }, /must exceed/); bad({ warmup: { days: 5, set: { "population.noise": 3 } } }, /cannot change/); bad({ "rules.fees.makerRate": 0.05 }, /must not exceed/);
  assert.throws(() => on({ "fundamental.volatilty": {} }), /unknown config path/);
  assert.equal(on({ attention: { elasticity: 1, halfLifeDays: 2, baselineHalfLifeDays: 5, maxMultiple: 3 }, "calendar.tradingDays": 3 }).attention!.elasticity, 1);
});
test("neutral mechanism settings reproduce the Phase I event stream exactly", () => {
  const a = runSimulation(preset("diverse")), same = (set: Record<string, unknown>, what: string) => assert.equal(runSimulation(on(set, preset("diverse"))).eventDigest, a.eventDigest, what);
  same({ "fundamental.volatility": { kind: "logsv", logVarianceStd: 0, persistence: 0.9 } }, "logsv"); same({ "fundamental.volatility": { kind: "garch", alpha: 0, beta: 0 } }, "garch"); same({ attention: { elasticity: 0, halfLifeDays: 2, baselineHalfLifeDays: 20, maxMultiple: 4 } }, "attention");
  same({ flow: { imbalanceStd: 0, persistence: 0.5 } }, "flow"); same({ switching: { reviewPerDay: 0, predisposition: 0, herding: 1, misalignment: 1 } }, "switching"); same({ maker: MAKER }, "maker"); same({ diagnostics: true }, "diagnostics");
});
test("every mechanism keeps the accounting exact and is reproducible", () => {
  const all = on({ "calendar.tradingDays": 12, "fundamental.volatility": { kind: "regime", highMultiple: 8, highShare: 0.3, persistence: 0.8 }, attention: { elasticity: 1.5, halfLifeDays: 2, baselineHalfLifeDays: 20, maxMultiple: 4 }, switching: { reviewPerDay: 0.5, predisposition: 0, herding: 2, misalignment: 0.5 }, flow: { imbalanceStd: 0.4, persistence: 0.7 }, maker: { ...MAKER, volatilityWidening: 1, adverseSelectionWeight: 1, inventoryLimit: 3, lossLimit: 0.002, minCapital: 0.9 }, "rules.fees.makerRate": 0.0003, diagnostics: true }, preset("diverse"));
  const a = runSimulation(all), b = runSimulation(all); assert.deepEqual(a.accountingViolations, []); assert.equal(resultHash(a), resultHash(b));
  assert.ok(new Set(a.diagnostics!.daily.map((d) => d.activity)).size > 3 && new Set(a.diagnostics!.daily.map((d) => d.chartists)).size > 2);
});
test("the P&L decomposition adds up to the trading result, group by group", () => {
  const r = runSimulation(on({ diagnostics: true, "calendar.tradingDays": 4 }, preset("diverse")));
  for (const g of r.diagnostics!.groups) assert.ok(Math.abs(g.spread + g.adverse + g.inventory - g.fees - g.tradingPnl) < 1, `${g.type}: ${g.spread + g.adverse + g.inventory - g.fees} vs ${g.tradingPnl}`);
  const m = r.diagnostics!.groups.find((g) => g.type === "marketMaker")!; assert.ok(m.spread > 0 && m.passiveShare! > 0.9);
  for (const k of ["spread", "adverse"] as const) assert.ok(Math.abs(r.diagnostics!.groups.reduce((s, g) => s + g[k], 0)) < 1, `${k} must sum to zero over buyers and sellers`);
});
test("snapshot and fork: a warm start continues exactly like an uninterrupted run", () => {
  for (const extra of [{}, { "fundamental.volatility": { kind: "garch", alpha: 0.2, beta: 0.7 }, attention: { elasticity: 1, halfLifeDays: 2, baselineHalfLifeDays: 20, maxMultiple: 4 }, switching: { reviewPerDay: 0.5, predisposition: 0, herding: 2, misalignment: 0.5 }, flow: { imbalanceStd: 0.4, persistence: 0.7 }, maker: { ...MAKER, adverseSelectionWeight: 1, inventoryLimit: 5, lossLimit: 0.001 } }]) {
    const long: SimEvent[] = [], fork: SimEvent[] = [], full = on({ ...extra, "calendar.tradingDays": 7 }, preset("diverse")), start = 3 * new Simulation(full).clock.stepsPerDay;
    runSimulation(full, { onEvent: (e) => { if (e.t >= start) long.push(e); } });
    const r = runSimulation(on({ ...extra, "calendar.tradingDays": 4, warmup: { days: 3, set: {} } }, preset("diverse")), { onEvent: (e) => fork.push(e) });
    assert.deepEqual(fork, long); assert.deepEqual(r.accountingViolations, []); assert.equal(r.tradingDays, 4); assert.equal(r.daily.length, 4 * full.universe.securities.length);
  }
});
test("treatment arms with the same warm-up start from one market state and differ only afterwards", () => {
  const w = { days: 6, set: { "rules.settlement.securities.lagDays": 2, "rules.settlement.cash.lagDays": 2 } }, a = on({ warmup: w }), b = on({ warmup: w, "rules.settlement.securities.lagDays": 0, "rules.settlement.cash.lagDays": 0 });
  assert.deepEqual(warmConfig(a), warmConfig(b)); assert.equal(stateHash(warmState(a)), stateHash(warmState(b)));
  assert.equal(stateHash(JSON.parse(JSON.stringify(warmState(b)))), stateHash(warmState(a)), "a state survives JSON storage"); assert.notEqual(stateHash(warmState({ ...a, seed: 77 })), stateHash(warmState(a)), "seeds never share a state");
  const x = runSimulation(a), y = runSimulation(b); assert.equal(x.metrics.giniStart, y.metrics.giniStart); assert.deepEqual(y.accountingViolations, []);
  assert.throws(() => new Simulation(on({ seed: 99 }), {}, warmState(a)), /does not fit/);
});
test("adaptive makers: position limit binds, losses cause pauses, the market survives without makers", () => {
  const base = { "calendar.tradingDays": 15, diagnostics: true, "fundamental.jumpsPerDay": 0.5 }, plain = runSimulation(on({ ...base, maker: MAKER })), strict = runSimulation(on({ ...base, maker: { ...MAKER, inventoryLimit: 1 } }));
  const risk = (r: typeof plain) => r.diagnostics!.groups.find((g) => g.type === "marketMaker")!.inventoryRisk; assert.ok(risk(strict) < risk(plain));
  const paused = runSimulation(on({ ...base, maker: { ...MAKER, lossLimit: 0.0005, pauseDays: 2 } })); assert.ok(paused.diagnostics!.makerPauses > 0 && paused.diagnostics!.makerPausedShare > 0);
  const gone = runSimulation(on({ ...base, maker: { ...MAKER, minCapital: 1 } })); assert.ok(gone.diagnostics!.makerExits > 0); assert.ok(gone.metrics.trades! > 0); assert.deepEqual(gone.accountingViolations, []);
});
