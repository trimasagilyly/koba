import { Ledger } from "../core/ledger.ts";
import { Exchange, type Listener, type Trade } from "../core/exchange.ts";
import { preset } from "../core/presets.ts";
import type { SimConfig } from "../core/config.ts";
export const NO_FEES = { buyRate: 0, sellRate: 0, sellTaxRate: 0 };
export function market(over: Partial<SimConfig["rules"]> = {}, agents = 4, prices = [20000], cash = 1e10, shares = 100000) {
  const rules = { ...preset("tiny").rules, ...over }, L = new Ledger(agents, prices.length);
  L.cash.fill(cash); L.shares.fill(shares); L.seal(prices);
  const trades: Trade[] = [], rejects: string[] = [], cancels: string[] = [];
  const listener: Listener = { trade: (t) => trades.push(t), reject: (_a, _s, _d, _q, r) => rejects.push(r), cancel: (_o, _q, r) => cancels.push(r) };
  const ex = new Exchange(rules, L, prices, listener); ex.mode = "continuous";
  return { ex, L, trades, rejects, cancels, rules };
}
