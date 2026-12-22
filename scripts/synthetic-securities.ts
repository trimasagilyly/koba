/** Writes data/sample/synthetic_securities.json: invented companies, used where the original project used a stock file of unknown origin.
 *  Every number comes from the generator below. The audited DEFECTS of the original file are planted on purpose, so that import checks have something to find. */
import { writeFileSync } from "node:fs";
import { keyed, STREAM } from "../core/rng.ts";

const g = keyed(20261222, STREAM.DESIGN), A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const tick = (p: number) => (p < 10_000 ? 10 : p < 50_000 ? 50 : 100);
const code = (i: number) => `Z${A[Math.floor(i / 26) % 26]}${A[i % 26]}${A[Math.floor(i / 676)]}`; // four letters starting with Z: not the format of a Vietnamese ticker
const out: Record<string, Record<string, unknown>> = {};
for (let i = 0; i < 608; i++) {
  const symbol = code(i), raw = 20_000 * Math.exp(0.8 * g.normal()), initialPrice = i === 0 ? 85_600 : Math.max(2000, Math.round(raw / tick(raw)) * tick(raw));
  const shares = i < 295 ? Math.round((4e14 / (i + 1) ** 0.9 / initialPrice) * Math.exp(0.1 * g.normal())) : undefined; // 313 records have no share count
  const exact = (initialPrice * (shares ?? 5e7 * Math.exp(g.normal()))) / 1e9, rich = i < 12; // planted: 12 large records with undated histories and inconsistent capitalisation
  const r: Record<string, unknown> = { symbol, name: `Synthetic company ${String(i + 1).padStart(3, "0")}`, exchange: "HOSE", sector: "Unknown", initialPrice, fundamentalValue: Math.round(initialPrice * Math.exp(0.15 * g.normal())), avgDailyVolume: Math.round(1e5 * Math.exp(1.5 * g.normal())), marketCap: Number((exact * (rich ? 1.2 + 0.3 * g.uniform() : 1)).toFixed(2)), priceLimit: 0.07, beta: Number((0.2 + 1.2 * g.uniform()).toFixed(2)), ...(shares ? { sharesOutstanding: shares } : {}) };
  if (rich || i >= 295) {
    let p = initialPrice; const h: number[] = [];
    for (let t = 0; t < 60; t++) { h.unshift(Math.round(p / 10) * 10); p *= Math.exp(-0.015 * g.normal()); }
    r.pe = Number((8 + 14 * g.uniform()).toFixed(2)); r.pb = Number((0.8 + 2 * g.uniform()).toFixed(2)); r.eps = Math.round(initialPrice / (r.pe as number)); r.priceHistory = h;
  }
  out[symbol] = r;
}
writeFileSync(new URL("../data/sample/synthetic_securities.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
