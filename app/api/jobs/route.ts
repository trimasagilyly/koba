import { existsSync } from "node:fs";
import { basename, join } from "node:path";
import { hashObject } from "../../../core/hash.ts";
import { buildPlan, type ExperimentSpec } from "../../../experiments/design.ts";
import * as store from "../../../experiments/store.ts";
import { dir, fail, handle, isId, startJob } from "../../lib/server.ts";

interface Body { kind: string; id?: string; spec?: ExperimentSpec; sample?: number; provider?: string; symbol?: string; plan?: string; upload?: string; fields?: Record<string, string>; map?: Record<string, string>; set?: Record<string, string> }
const FIELDS = ["name", "kind", "source", "license", "currency", "price-unit", "adjustment", "effective-date", "notes", "band-pct"];

export const POST = handle(async (req) => {
  const b = (await req.json()) as Body, id = b.id ?? "";
  switch (b.kind) {
    case "run": {
      if (!b.spec) { if (!isId(id) || !existsSync(store.expDir(id))) fail(404, `no experiment ${id}`); return startJob("run", store.loadSpec(id).title, ["run", id], id); }
      let plan; try { plan = buildPlan(b.spec); } catch (e) { return fail(400, (e as Error).message); }
      const file = dir("specs", `${b.spec.slug}-${hashObject(b.spec).slice(0, 12)}.json`);
      store.writeJson(file, b.spec);
      return startJob("run", b.spec.title || b.spec.slug, ["run", file], plan.experimentId);
    }
    case "analyze": case "export": case "verify":
      if (!isId(id) || !existsSync(store.expDir(id))) fail(404, `no experiment ${id}`);
      return startJob(b.kind, `${{ analyze: "Analyse", export: "Export", verify: "Verify" }[b.kind]} ${store.loadSpec(id).title}`, [b.kind, id, ...(b.kind === "verify" && Number.isInteger(b.sample) ? ["--sample", String(b.sample)] : [])], id);
    case "provider":
      if (b.provider === "synthetic-snapshot") return startJob("provider", "Import the synthetic example", ["data", "provider", "synthetic-snapshot"], null);
      if (b.provider === "arch-index" && ["sp500", "nasdaq"].includes(b.symbol ?? "")) return startJob("provider", `Import ${b.symbol} daily index`, ["data", "provider", "arch-index", `--symbol=${b.symbol}`], null);
      if (b.provider === "vndirect-daily" && /^[A-Z0-9]{2,12}$/.test(b.symbol ?? "")) return startJob("provider", `Download ${b.symbol} daily history`, ["data", "provider", "vndirect-daily", `--symbol=${b.symbol}`], null);
      return fail(400, "unknown provider");
    case "import": {
      const f = dir("uploads", basename(b.upload ?? "")); if (!b.upload || !existsSync(f)) fail(400, "upload the file first");
      const args = ["data", "import", f];
      for (const [k, v] of Object.entries(b.fields ?? {})) if (FIELDS.includes(k) && v !== "") args.push(`--${k}=${v}`);
      for (const [k, v] of Object.entries(b.map ?? {})) if (v) args.push(`--map=${k}=${v}`);
      for (const [k, v] of Object.entries(b.set ?? {})) if (v) args.push(`--set=${k}=${v}`);
      return startJob("import", `Import ${b.fields?.name ?? b.upload}`, args, null);
    }
    case "calibrate": {
      const f = join(store.REPO, "research/plans", basename(b.plan ?? "")); if (!b.plan || !existsSync(f)) fail(404, "no such calibration plan");
      return startJob("calibrate", `Calibrate ${basename(f, ".json")}`, [store.readJson<{ schema?: string }>(f).schema?.endsWith("/2") ? "calibrate2" : "calibrate", f], null);
    }
    default: return fail(400, `unknown job kind "${b.kind}"`);
  }
});
