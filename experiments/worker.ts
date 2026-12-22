import { parentPort } from "node:worker_threads";
import type { SimConfig } from "../core/config.ts";
import { resultHash, runSimulation } from "../core/sim.ts";

parentPort!.on("message", (m: { index: number; config: SimConfig }) => {
  const started = new Date().toISOString(), t = performance.now();
  try { const result = runSimulation(m.config); parentPort!.postMessage({ index: m.index, started, ms: performance.now() - t, result, hash: resultHash(result) }); }
  catch (e) { parentPort!.postMessage({ index: m.index, started, ms: performance.now() - t, error: (e as Error).stack ?? String(e) }); }
});
