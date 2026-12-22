/** Is it the lag or the release time? The same lag with release at the open, at 13:00 and at the close of the morning. Usage: release_time.mts [replications] [days] */
import { writeFileSync } from "node:fs";
import { withOverrides, type SimConfig } from "../../core/config.ts";
import { preset, SETTLEMENT } from "../../core/presets.ts";
import { deriveSeed } from "../../core/rng.ts";
import { runPool } from "../../experiments/run.ts";
const R = Number(process.argv[2] ?? 24), D = Number(process.argv[3] ?? 30), rule = (lag: number, at: string) => JSON.parse(JSON.stringify(SETTLEMENT.T2_1300).replaceAll('"13:00"', JSON.stringify(at)).replaceAll(/"(\w*[dD]ays|lag)":2/g, (_, k) => `"${k}":${lag}`));
const arms: Record<string, unknown> = { "T+2 13:00": SETTLEMENT.T2_1300, "T+2 open": rule(2, "09:00"), "T+1 13:00": rule(1, "13:00"), "T+1 open": SETTLEMENT.T1_open, "T+3 13:00": rule(3, "13:00"), "T+3 open": SETTLEMENT.T3_open, "T+0": SETTLEMENT.T0 }, names = Object.keys(arms), cfg: SimConfig[] = [];
console.log(JSON.stringify(arms));
for (let r = 0; r < R; r++) for (const a of names) cfg.push({ ...withOverrides(preset("vn-baseline"), { "calendar.tradingDays": D, "rules.settlement": arms[a], warmup: { days: 20, set: { "rules.settlement": SETTLEMENT.T2_1300 } } }), seed: deriveSeed(20261227, r) });
const M: Record<string, number | null>[] = []; await runPool(cfg, 1, (x) => { if (!x.result) throw new Error(x.error); M[x.index] = x.result.metrics; }, undefined, names.length);
const rows = names.slice(1).flatMap((a, j) => ["depthMn", "quotedSpreadBps", "realizedVolDaily", "valueBn"].map((k) => { const c = Array.from({ length: R }, (_, r) => M[r * names.length][k]!), d = c.map((x, r) => M[r * names.length + j + 1][k]! - x), m = (x: number[]) => x.reduce((p, q) => p + q, 0) / R, e = m(d), se = Math.sqrt(d.reduce((p, q) => p + (q - e) ** 2, 0) / (R - 1) / R); return { arm: a, outcome: k, relative_pct: (100 * e) / m(c), relative_se: (100 * se) / m(c) }; }));
for (const a of names.slice(1)) console.log(a.padEnd(10), rows.filter((r) => r.arm === a).map((r) => `${r.outcome} ${r.relative_pct.toFixed(2)} (${r.relative_se.toFixed(2)})`).join("  "));
writeFileSync(new URL("../benchmarks/phase2/release_time.json", import.meta.url), JSON.stringify({ schema: "polisim.study/1", study: "settlement lag against release time", data: "synthetic", control: "T+2 13:00", replications: R, days: D, warmup: 20, masterSeed: 20261227, rows }, null, 1) + "\n");
