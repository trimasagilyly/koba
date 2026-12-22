/** Runs the same engine as the command line, inside the browser. Seeking re-runs from the start, which is exact because runs are deterministic. */
import { configHash, type SimConfig } from "../../core/config.ts";
import { Simulation, resultHash, type RunResult, type SecuritySeries, type SimEvent } from "../../core/sim.ts";

export type WorkerIn = { k: "load"; config: SimConfig; id: number } | { k: "seek"; step: number; id: number } | { k: "finish"; id: number };
type TradeEvent = Extract<SimEvent, { k: "trade" }>;
export interface Snapshot {
  id: number; step: number; totalSteps: number; stepsPerDay: number; time: string; session: string; configHash: string;
  series: SecuritySeries[]; times: string[]; books: { bids: { price: number; qty: number; orders: number }[]; asks: { price: number; qty: number; orders: number }[] }[];
  trades: { step: number; time: string; s: number; p: number; q: number; agg: number; buyer: number; seller: number }[]; last: number[]; ref: number[]; halted: boolean[]; events: number;
  result: RunResult | null; resultHash: string | null; ms: number;
}
export type WorkerOut = { k: "snapshot"; snap: Snapshot } | { k: "error"; id: number; message: string };

let sim: Simulation | null = null, cfg: SimConfig | null = null, tape: TradeEvent[] = [], count = 0;
const boot = () => { tape = []; count = 0; sim = new Simulation(cfg!, { series: true, onEvent: (e) => { count++; if (e.k === "trade") { tape.push(e); if (tape.length > 4000) tape = tape.slice(-2000); } } }); };
const post = (m: WorkerOut) => (self as unknown as { postMessage(m: WorkerOut): void }).postMessage(m);
self.onmessage = (ev: MessageEvent<WorkerIn>) => {
  const m = ev.data, t = performance.now();
  try {
    if (m.k === "load") { cfg = m.config; boot(); }
    const target = m.k === "finish" ? Infinity : m.k === "seek" ? m.step : 0;
    if (sim!.step > target) boot();
    const s = sim!;
    while (!s.done && s.step < target) s.advance();
    const at = Math.max(0, s.step - 1), n = s.step;
    post({ k: "snapshot", snap: {
      id: m.id, step: n, totalSteps: s.clock.totalSteps, stepsPerDay: s.clock.stepsPerDay, time: s.clock.timestamp(at), session: s.clock.sessions[s.clock.sessionIdx[s.clock.sod(at)]].name, configHash: configHash(s.cfg),
      series: s.series!, times: Array.from({ length: n }, (_, i) => s.clock.timestamp(i)), books: s.ex.books.map((b) => ({ bids: b.bids.ladder(40), asks: b.asks.ladder(40) })),
      trades: tape.slice(-400).reverse().map((x) => ({ step: x.t, time: s.clock.timestamp(x.t), s: x.s, p: x.p, q: x.q, agg: x.agg, buyer: x.b, seller: x.se })), last: Array.from(s.ex.lastPrice), ref: Array.from(s.ex.referencePrice), halted: Array.from(s.ex.halted, Boolean), events: count,
      ...(s.done ? (() => { const r = s.result(); return { result: r, resultHash: resultHash(r) }; })() : { result: null, resultHash: null }), ms: performance.now() - t,
    } });
  } catch (e) { post({ k: "error", id: m.id, message: (e as Error).message }); }
};
