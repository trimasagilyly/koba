import { join } from "node:path";
import * as store from "../../../../experiments/store.ts";
import { dir, fail, handle, isId, jobLog, readJob } from "../../../lib/server.ts";

type C = { params: Promise<{ id: string }> };
const get = async (c: C) => { const { id } = await c.params; return (isId(id) && readJob(id)) || fail(404, "no such job"); };
export const GET = handle(async (_r, c: C) => { const job = await get(c); return { job, log: jobLog(job.id) }; });
/** Cancel. Experiments stop after the runs in progress and can be resumed. */
export const DELETE = handle(async (_r, c: C) => {
  const job = await get(c);
  if (job.state !== "running" || !job.pid) fail(409, "the job is not running");
  if (job.kind === "run" && job.target) store.writeAtomic(join(store.expDir(job.target), "cancel"), ""); else store.writeAtomic(dir("jobs", `${job.id}.json.cancel`), "");
  return { ok: true };
});
