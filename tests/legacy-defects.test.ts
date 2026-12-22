/** Independent reproduction of the audited defects against the frozen original code.
 *  These tests assert that the DEFECT EXISTS in the legacy engine. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadLegacyStocks, runLegacy, withSeededRandom } from "./legacy/harness.ts";
import { SIM_STOCKS, SIM_SYMBOLS } from "./legacy/utils/stockData.ts";
import { matchOrders, type StockLOB, type SettlementEntry } from "./legacy/utils/matchOrders.ts";
import { computeHFTQuotes } from "./legacy/utils/computeHFTQuotes.ts";
import { agentDecideForStock } from "./legacy/utils/agentDecide.ts";
import { computeGini } from "./legacy/utils/computeGini.ts";
import { rsi } from "./legacy/utils/rsi.ts";
import { createAgents } from "./legacy/utils/createAgents.ts";
import { seedAgentWealth } from "./legacy/utils/seedAgentWealth.ts";
import { buildLOBs } from "./legacy/utils/buildLOBs.ts";
import { TICK_LIMITS, TICKS_PER_SIM_DAY } from "./legacy/constants/simulation.ts";
import type { Agent, Order, AgentType, SettlementType } from "./legacy/types.ts";

loadLegacyStocks();
const agent = (id: number, type: AgentType, cash: number, shares: number, sym = "X"): Agent =>
  ({ id, type, cash, shares: { [sym]: shares }, lockedCash: 0, lockedShares: { [sym]: 0 } });
const order = (id: number, agentId: number, side: "buy" | "sell", price: number, qty = 100): Order => ({ id, agentId, side, price, qty, timestamp: id });
const stats = () => ({ fundamentalist: { count: 0, value: 0 }, momentum: { count: 0, value: 0 }, hft: { count: 0, value: 0 }, noise: { count: 0, value: 0 } });
const match = (s: SettlementType, mid = 100, bid = 111, ask = 109) => {
  const lob: StockLOB = { bids: [order(1, 1, "buy", bid)], asks: [order(2, 2, "sell", ask)], midPrice: mid, priceHistory: [] };
  const q: SettlementEntry[] = [];
  return matchOrders(lob, "X", [agent(1, "noise", 1e9, 0), agent(2, "noise", 0, 1000)], s, q, 0, stats(), 60).trades;
};

test("A: settlement label alone changes price impact, HFT spread and noise activity", () => {
  assert.notEqual(match("T+0")[0].price, match("T+2.5")[0].price); // 0.25 vs 0.15 impact
  const t0 = computeHFTQuotes(20000, 1000, 1000, 300, true), t2 = computeHFTQuotes(20000, 1000, 1000, 300, false);
  assert.ok(Math.abs(t2.spreadHalf / t0.spreadHalf - 1.5) < 1e-9); // 1.2 / 0.8
  const activity = (s: SettlementType) => withSeededRandom(1, () => {
    let n = 0; const a = agent(1, "noise", 1e12, 1e6, SIM_SYMBOLS[0]);
    for (let i = 0; i < 20000; i++) if (agentDecideForStock(a, SIM_STOCKS[0], 85600, Array(60).fill(85600), { current: 0 }, 7, s)) n++;
    return n;
  });
  const ratio = activity("T+0") / activity("T+2.5");
  assert.ok(ratio > 1.85 && ratio < 2.15, `noise ratio ${ratio}`);
});

test("B: legacy executes outside the crossing orders' limit interval", () => {
  const p = match("T+2.5")[0].price; // seller limit 109, buyer limit 111
  assert.ok(p < 109, `executed at ${p}, below the seller's limit 109`);
  const r = withSeededRandom(7, () => runLegacy({ settlement: "T+2.5", ticks: 40 }));
  assert.ok(r.outsideLimit.count > 0, "violations also occur in a full run");
});

test("C: legacy Gini depends on share COUNT not value (single proxy price)", () => {
  // Two agents with identical true wealth, one holds 10 shares @100k, other 1000 @1k.
  const a = agent(1, "noise", 0, 10), b = agent(2, "noise", 0, 1000);
  assert.ok(computeGini([a, b], 1000) > 0.4, "equal true wealth must give Gini 0, legacy reports large inequality");
});

test("D: legacy output is not reproducible", () => {
  const f = () => runLegacy({ settlement: "T+0", ticks: 3 }).index;
  assert.notEqual(f(), f());
});

test("E: 1H, 1D and 1W all span ~5 simulated days", () => {
  for (const k of ["1H", "1D", "1W"] as const) assert.equal(TICK_LIMITS[k] / TICKS_PER_SIM_DAY[k], 5);
});

test("F: dataset issues of the original file, planted in its synthetic replacement", () => {
  const all = Object.values(JSON.parse(readFileSync(new URL("../data/sample/synthetic_securities.json", import.meta.url), "utf8"))) as Record<string, unknown>[];
  assert.equal(all.length, 608);
  assert.ok(all.every((s) => s.exchange === "HOSE" && s.sector === "Unknown"));
  assert.equal(SIM_STOCKS.filter((s) => s.priceHistory?.length).length, 12);
  assert.equal(SIM_STOCKS.filter((s) => (s.pe ?? 0) > 0 && (s.pb ?? 0) > 0).length, 12);
  assert.equal(SIM_STOCKS.filter((s) => Math.abs(s.marketCap / ((s.initialPrice * s.sharesOutstanding) / 1e9) - 1) > 0.1).length, 12);
  assert.equal(all.filter((s) => s.sharesOutstanding === undefined).length, 313); // additional finding
});

test("G: HFT short orders are created but can never execute", () => {
  const sym = SIM_SYMBOLS[0], hft = agent(3, "hft", 1e12, 0, sym);
  const o = withSeededRandom(3, () => {
    for (let i = 0; i < 200; i++) { const x = agentDecideForStock(hft, SIM_STOCKS[0], 85600, Array(60).fill(85600), { current: 0 }, 7, "T+0"); if (x?.side === "sell") return x; }
    return null;
  });
  assert.ok(o, "legacy emits a sell order with zero inventory");
  const lob: StockLOB = { bids: [order(9, 1, "buy", 1e6, 100)], asks: [o!], midPrice: 85600, priceHistory: [] };
  assert.equal(matchOrders(lob, sym, [agent(1, "noise", 1e12, 0, sym), hft], "T+0", [], 0, stats(), 60).trades.length, 0);
});

test("G: no reservations - the same cash backs several orders", () => {
  const a = agent(1, "noise", 85600 * 100 * 1.2, 0, SIM_SYMBOLS[0]);
  const orders = withSeededRandom(5, () => Array.from({ length: 400 }, () => agentDecideForStock(a, SIM_STOCKS[0], 85600, Array(60).fill(85600), { current: 0 }, 7, "T+0")).filter((o) => o?.side === "buy"));
  assert.ok(orders.reduce((s, o) => s + o!.price * o!.qty, 0) > a.cash * 2);
});

test("G: population mix changes aggregate wealth; lot rounding loses capital", () => {
  const total = (pct: [number, number, number, number]) => withSeededRandom(1, () => {
    const as = createAgents(...pct); seedAgentWealth(as, 50);
    const px = Object.fromEntries(SIM_STOCKS.map((s) => [s.symbol, s.initialPrice]));
    return as.reduce((s, a) => s + a.cash + Object.entries(a.shares).reduce((v, [k, q]) => v + q * px[k], 0), 0);
  });
  const base = total([15, 60, 5, 20]);
  assert.ok(base < 1e14 - 1e9, "rounding remainder vanished");
  assert.ok(total([25, 75, 0, 0]) < 0.75e14, "removing groups removed 30% of all wealth");
});

test("G: flat-series RSI returns 100 (max overbought) and history is flat-synthetic", () => {
  assert.equal(rsi(Array(30).fill(50)), 100);
  const lob = buildLOBs()[SIM_SYMBOLS[0]];
  assert.equal(new Set(lob.priceHistory).size, 1); // fake flat history...
  assert.equal(lob.priceHistory.length, 60); // ...longer than 40, so historical sigma is bypassed
});
