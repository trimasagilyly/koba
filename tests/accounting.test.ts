import { test } from "node:test"; import assert from "node:assert/strict"; import fc from "fast-check";
import { BUY, SELL } from "../core/book.ts"; import { SETTLEMENT, preset } from "../core/presets.ts"; import { Simulation, apportion } from "../core/sim.ts"; import { withOverrides } from "../core/config.ts";
import * as st from "../core/stats.ts"; import { market, NO_FEES } from "./helpers.ts";

test("REGRESSION C: every position is valued at its own price", () => {
  const { L } = market({}, 2, [100000, 1000], 0, 0); L.shares[0] = 10; L.shares[3] = 1000;
  assert.equal(L.nav(0, [100000, 1000]), 1_000_000); assert.equal(L.nav(1, [100000, 1000]), 1_000_000);
  assert.equal(st.gini([L.nav(0, [100000, 1000]), L.nav(1, [100000, 1000])]), 0);
});
test("T+2 13:00: shares and cash are unusable until 13:00 on the second trading day", () => {
  const { ex, L } = market({ fees: NO_FEES, settlement: SETTLEMENT.T2_1300 }, 2, [20000], 1e7, 100);
  ex.submit(0, 0, SELL, 100, 20000); ex.submit(1, 0, BUY, 100, 20000);
  assert.equal(L.shares[1], 100); assert.equal(L.receivableShares[1], 100); assert.equal(L.receivableCash[0], 2e6); assert.equal(L.cash[0], 1e7);
  assert.equal(ex.submit(1, 0, SELL, 200, 20000), "INSUFFICIENT_SHARES");
  L.settle(1, 86400); L.settle(2, 13 * 3600 - 1); assert.equal(L.shares[1], 100);
  L.settle(2, 13 * 3600); assert.equal(L.shares[1], 200); assert.equal(L.cash[0], 1.2e7); assert.equal(L.pendingObligations(), 0);
});
test("T+0 delivers immediately; T+1/T+3 deliver at the open", () => {
  const a = market({ settlement: SETTLEMENT.T0 }, 2, [20000], 1e7, 100); a.ex.submit(0, 0, SELL, 100, 20000); a.ex.submit(1, 0, BUY, 100, 20000); assert.equal(a.L.shares[1], 200);
  for (const [k, d] of [["T1_open", 1], ["T3_open", 3]] as const) { const m = market({ settlement: SETTLEMENT[k] }, 2, [20000], 1e7, 100); m.ex.submit(0, 0, SELL, 100, 20000); m.ex.submit(1, 0, BUY, 100, 20000); m.L.settle(d - 1, 86400); assert.equal(m.L.shares[1], 100); m.L.settle(d, 0); assert.equal(m.L.shares[1], 200); }
});
test("fees and sales tax are exact and land in the fee account", () => {
  const { ex, L } = market({ settlement: SETTLEMENT.T0 }, 2, [20000], 1e7, 100); ex.submit(0, 0, SELL, 100, 20000); ex.submit(1, 0, BUY, 100, 20000);
  assert.equal(L.cash[1], 1e7 - 2e6 - 3000); assert.equal(L.cash[0], 1e7 + 2e6 - 3000 - 2000); assert.equal(L.feeAccount, 8000);
});
test("realised and unrealised P&L (average cost)", () => {
  const { ex, L } = market({ fees: NO_FEES, settlement: SETTLEMENT.T0 }, 2, [20000], 1e8, 0); L.shares[0] = 1000; L.seal([20000]);
  ex.submit(0, 0, SELL, 100, 20000); ex.submit(1, 0, BUY, 100, 20000); ex.submit(0, 0, SELL, 100, 21000); ex.submit(1, 0, BUY, 100, 21000);
  assert.equal(L.avgCost[1], 20500); assert.equal(L.realized[0], 100000); assert.equal(L.unrealized(1, [21000]), 100000);
  ex.submit(0, 0, BUY, 100, 21000); ex.submit(1, 0, SELL, 100, 21000); assert.equal(L.realized[1], 50000);
});
test("REGRESSION G: aggregate wealth is exact and independent of composition", () => {
  for (const set of [{}, { "population.marketMaker": 0 }, { "population.momentum": 0, "population.noise": 3 }, { "wealth.mode": "perCapita" }]) {
    const s = new Simulation(withOverrides(preset("vn-baseline"), set)); assert.equal(st.sum(s.initialNav), 1e12);
  }
});
test("PROPERTY: apportionment is exact", () => fc.assert(fc.property(fc.integer({ min: 0, max: 1e12 }), fc.array(fc.double({ min: 0.001, max: 1000, noNaN: true }), { minLength: 1, maxLength: 60 }), (t, w) => { const p = apportion(t, w); return p.reduce((a, b) => a + b, 0) === t && p.every((x) => x >= 0); }), { seed: 1 }));
test("trading P&L sums to minus total fees (zero-sum market)", () => {
  for (const p of ["tiny", "vn-baseline", "diverse"]) { const r = new Simulation(preset(p)).run(), pnl = r.distribution.groups.reduce((s, g) => s + g.tradingPnl, 0), fees = r.distribution.groups.reduce((s, g) => s + g.fees, 0); assert.equal(r.accountingViolations.length, 0); assert.ok(Math.abs(pnl + fees) < 1, `${p}: ${pnl} vs ${-fees}`); }
});
test("Gini, Lorenz, top shares, Theil: known values", () => {
  assert.equal(st.gini([5, 5, 5, 5]), 0); assert.ok(Math.abs(st.gini([0, 0, 0, 1]) - 0.75) < 1e-12); assert.ok(Math.abs(st.gini([1, 2, 3, 4]) - 0.25) < 1e-12);
  assert.deepEqual(st.lorenz([1, 1, 2, 4], 4).map((x) => x[1]), [0, 0.125, 0.25, 0.5, 1]); assert.equal(st.topShare([1, 1, 2, 4], 0.25), 0.5);
  const t = st.theil([1, 1, 3, 3], [0, 0, 1, 1]); assert.ok(Math.abs(t.within) < 1e-12 && Math.abs(t.between - (0.25 * Math.log(0.5) + 0.75 * Math.log(1.5))) < 1e-12);
});
test("PROPERTY: Gini equals the mean-difference definition and twice the Lorenz area", () => fc.assert(fc.property(fc.array(fc.integer({ min: 1, max: 1e6 }), { minLength: 2, maxLength: 40 }), (w) => {
  let d = 0; for (const a of w) for (const b of w) d += Math.abs(a - b); const g = d / (2 * w.length ** 2 * st.mean(w));
  const L = st.lorenz(w, w.length); let area = 0; for (let i = 1; i < L.length; i++) area += ((L[i][1] + L[i - 1][1]) / 2) * (L[i][0] - L[i - 1][0]);
  assert.ok(Math.abs(st.gini(w) - g) < 1e-9 && Math.abs(1 - 2 * area - g) < 1e-9);
}), { seed: 3 }));
test("REGRESSION G: flat-series RSI is neutral", () => { assert.equal(st.rsi(Array(20).fill(5)), 50); assert.equal(st.rsi(Array.from({ length: 20 }, (_, i) => i + 1)), 100); assert.ok(Number.isNaN(st.rsi([1, 2]))); });
test("risk metrics on hand-checked inputs", () => {
  assert.ok(Math.abs(st.maxDrawdown([100, 120, 90, 110]) - 0.25) < 1e-12);
  const r = Array.from({ length: 101 }, (_, i) => (i - 50) / 1000); assert.ok(Math.abs(st.valueAtRisk(r, 0.95) - 0.045) < 1e-12); assert.ok(Math.abs(st.expectedShortfall(r, 0.95) - 0.0475) < 1e-12);
  assert.equal(st.quantile([1, 2, 3, 4], 0.5), 2.5); assert.ok(Math.abs(st.acf([1, 2, 3, 4], 1) - 0.25) < 1e-12);
});
