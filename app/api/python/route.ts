import { fail, handle, isId, python } from "../../lib/server.ts";

interface Body { op: string; id: string; symbol?: string; sql?: string; by?: string; evidence?: string; shares?: Record<string, number> }
export const POST = handle(async (req) => {
  const b = (await req.json()) as Body;
  if (!isId(b.id)) fail(400, "invalid dataset id");
  const sym = b.symbol ? [`--symbol=${b.symbol}`] : [];
  switch (b.op) {
    case "preview": case "diagnose": return python(["data", b.op, b.id, ...sym]);
    case "query": return python(["data", "query", b.id, "--", b.sql ?? ""]);
    case "attest": return python(["data", "attest", b.id, `--by=${b.by ?? ""}`, `--evidence=${b.evidence ?? ""}`]);
    case "universe": return python(["data", "universe", b.id, ...Object.entries(b.shares ?? {}).map(([k, v]) => `--shares=${k}=${v}`)]);
    default: return fail(400, "unknown operation");
  }
});
/** Dataset preview is a read, so it is also a GET. */
export const GET = handle((req) => { const q = new URL(req.url).searchParams, id = q.get("id"), s = q.get("symbol"); return q.get("op") === "preview" && isId(id) ? python(["data", "preview", id, ...(s ? [`--symbol=${s}`] : [])]) : fail(400, "unknown operation"); });
