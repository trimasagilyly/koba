/** Headless port of the interval body in the original app/hooks/useSimulation.ts (fadb468).
 *  Used for defect reproduction and for the legacy performance baseline. */
import { readFileSync } from "node:fs";
import type { SettlementType, TimeScale, AgentTradeStat, ActiveAgentType, Trade } from "./types.ts";
import { initStockData, SIM_STOCKS, SIM_SYMBOLS, BASE_POINT } from "./utils/stockData.ts";
import { createAgents } from "./utils/createAgents.ts";
import { seedAgentWealth } from "./utils/seedAgentWealth.ts";
import { buildLOBs } from "./utils/buildLOBs.ts";
import { agentDecideForStock } from "./utils/agentDecide.ts";
import { matchOrders, type SettlementEntry } from "./utils/matchOrders.ts";
import { computeVNIndex } from "./utils/computeVNIndex.ts";
import { TICKS_PER_SIM_DAY } from "./constants/simulation.ts";

export function loadLegacyStocks() {
  initStockData(JSON.parse(readFileSync(new URL("../../data/sample/synthetic_securities.json", import.meta.url), "utf8")));
}

/** Small PRNG used to replace Math.random so legacy runs can be compared. */
export function withSeededRandom<T>(seed: number, fn: () => T): T {
  const original = Math.random;
  let s = seed >>> 0;
  Math.random = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try { return fn(); } finally { Math.random = original; }
}

export function runLegacy(opts: { settlement: SettlementType; ticks: number; timeScale?: TimeScale; pct?: [number, number, number, number]; driftPct?: number }) {
  const { settlement, ticks, timeScale = "1D", pct = [15, 60, 5, 20], driftPct = 7 } = opts;
  const agents = createAgents(...pct);
  seedAgentWealth(agents, SIM_SYMBOLS.length);
  const lobs = buildLOBs();
  const queue: SettlementEntry[] = [];
  const orderId = { current: 0 };
  const byType: Record<ActiveAgentType, AgentTradeStat> = {
    fundamentalist: { count: 0, value: 0 }, momentum: { count: 0, value: 0 }, hft: { count: 0, value: 0 }, noise: { count: 0, value: 0 },
  };
  const trades: Trade[] = [];
  const outsideLimit = { count: 0, total: 0 };
  let volume = 0, orders = 0, index = BASE_POINT, prev = BASE_POINT;
  for (let tick = 1; tick <= ticks; tick++) {
    for (let i = queue.length - 1; i >= 0; i--) {
      const e = queue[i];
      if (e.tick > tick) continue;
      queue.splice(i, 1);
      const a = agents.find((x) => x.id === e.agentId)!;
      if (e.cash > 0) { a.lockedCash = Math.max(0, a.lockedCash - e.cash); a.cash += e.cash; }
      if (e.shares > 0) { a.lockedShares[e.symbol] = Math.max(0, a.lockedShares[e.symbol] - e.shares); a.shares[e.symbol] += e.shares; }
    }
    const marketReturn = (index - prev) / prev;
    const per = Math.max(15, Math.floor((agents.length / SIM_SYMBOLS.length) * 1.2));
    const shuffled = [...agents].sort(() => Math.random() - 0.5);
    const prices: Record<string, number> = {};
    for (let si = 0; si < SIM_SYMBOLS.length; si++) {
      const sym = SIM_SYMBOLS[si], lob = lobs[sym];
      const base = (tick * per + si * per) % agents.length;
      for (let k = 0; k < per; k++) {
        const o = agentDecideForStock(shuffled[(base + k) % shuffled.length], SIM_STOCKS[si], lob.midPrice, lob.priceHistory, orderId, driftPct, settlement, marketReturn);
        if (!o || !isFinite(o.price) || o.price <= 0) continue;
        orders++;
        (o.side === "buy" ? lob.bids : lob.asks).push(o);
      }
      lob.bids.sort((a, b) => b.price - a.price || a.timestamp - b.timestamp);
      lob.asks.sort((a, b) => a.price - b.price || a.timestamp - b.timestamp);
      lob.bids = lob.bids.slice(0, 50); lob.asks = lob.asks.slice(0, 50);
      // Limit interval of the FIRST match is known exactly: [best ask, best bid].
      const bb = lob.bids[0]?.price, ba = lob.asks[0]?.price;
      const r = matchOrders(lob, sym, agents, settlement, queue, tick, byType, TICKS_PER_SIM_DAY[timeScale]);
      if (r.trades.length && bb !== undefined && ba !== undefined) {
        outsideLimit.total++;
        const p = r.trades[0].price;
        if (p > bb + 1e-9 || p < ba - 1e-9) outsideLimit.count++;
      }
      trades.push(...r.trades); volume += r.volumeDelta;
      lob.priceHistory.push(lob.midPrice); if (lob.priceHistory.length > 500) lob.priceHistory.shift();
      prices[sym] = lob.midPrice;
    }
    prev = index; index = computeVNIndex(prices);
  }
  return { agents, trades, volume, orders, index, outsideLimit, byType, lobs };
}
