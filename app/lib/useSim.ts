"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SimConfig } from "../../core/config.ts";
import type { Snapshot, WorkerIn, WorkerOut } from "./sim.worker.ts";

/** One engine instance in a Web Worker. Requests are coalesced: only the newest seek waits while one is in progress. */
export function useSim() {
  const w = useRef<Worker | null>(null), n = useRef(0), pending = useRef(false), queued = useRef<WorkerIn | null>(null), [snap, setSnap] = useState<Snapshot | null>(null), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => () => { w.current?.terminate(); w.current = null; }, []);
  const send = useCallback((m: WorkerIn) => {
    if (!w.current) {
      w.current = new Worker(new URL("./sim.worker.ts", import.meta.url), { type: "module" });
      w.current.onmessage = (e: MessageEvent<WorkerOut>) => {
        pending.current = false; const next = queued.current; queued.current = null;
        if (e.data.k === "error") setError(e.data.message); else { setError(null); setSnap(e.data.snap); }
        if (next) { pending.current = true; w.current!.postMessage(next); } else setBusy(false);
      };
    }
    if (pending.current && m.k !== "load") { queued.current = m; return; }
    pending.current = true; setBusy(true); w.current.postMessage(m);
  }, []);
  const load = useCallback((config: SimConfig) => { queued.current = null; send({ k: "load", config, id: ++n.current }); }, [send]);
  const seek = useCallback((step: number) => send({ k: "seek", step, id: ++n.current }), [send]);
  const finish = useCallback(() => send({ k: "finish", id: ++n.current }), [send]);
  return { snap, error, busy, load, seek, finish };
}
