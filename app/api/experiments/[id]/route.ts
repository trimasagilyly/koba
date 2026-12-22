import { existsSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { METRICS } from "../../../../core/metricDefs.ts";
import { readText } from "../../../../experiments/platform.ts";
import * as store from "../../../../experiments/store.ts";
import { dir, fail, handle, isId } from "../../../lib/server.ts";
import type { Analysis, ExperimentDetail, Row } from "../../../lib/types.ts";

function parseCsv(path: string): Row[] {
  if (!existsSync(path)) return [];
  const rows: string[][] = [[""]]; let quoted = false;
  const s = readText(path);
  for (let i = 0; i < s.length; i++) {
    const c = s[i], r = rows[rows.length - 1];
    if (quoted) { if (c === '"') { if (s[i + 1] === '"') { r[r.length - 1] += '"'; i++; } else quoted = false; } else r[r.length - 1] += c; }
    else if (c === '"') quoted = true; else if (c === ",") r.push(""); else if (c === "\n") rows.push([""]); else r[r.length - 1] += c;
  }
  const [head, ...body] = rows, text = (h: string) => /^(run_id|cell_label|factor:|arm$|result_hash|validation_status|type$)/.test(h);
  return body.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, text(h) ? r[i] : r[i] === "" ? null : Number(r[i])])));
}
/** A package may be rebuilt while this runs: files that disappear in between are left out. */
const gone = <T,>(act: () => T, otherwise: T): T => { try { return act(); } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return otherwise; throw e; } };
const walk = (root: string, d = root): { path: string; size: number }[] => gone(() => readdirSync(d, { withFileTypes: true }), []).flatMap((e) => (e.isDirectory() ? (["software", "reproduction"].includes(e.name) ? [] : walk(root, join(d, e.name))) : gone(() => [{ path: relative(root, join(d, e.name)), size: statSync(join(d, e.name)).size }], [])));

export const GET = handle(async (_req, ctx: { params: Promise<{ id: string }> }): Promise<ExperimentDetail> => {
  const { id } = await ctx.params;
  if (!isId(id) || !existsSync(join(store.expDir(id), "manifest.json"))) fail(404, `no experiment ${id}`);
  const d = store.expDir(id), a = join(d, "analysis/analysis.json"), t = join(d, "tables/runs.csv"), pkg = dir("exports", id);
  return {
    id, manifest: store.readJson(join(d, "manifest.json")), spec: store.loadSpec(id), status: store.readStatus(id), metrics: METRICS, analysis: existsSync(a) ? store.readJson<Analysis>(a) : null,
    analysisStale: existsSync(a) && existsSync(t) && statSync(t).mtimeMs > statSync(a).mtimeMs, runs: parseCsv(t), groups: parseCsv(join(d, "tables/groups.csv")),
    files: [...walk(join(d, "tables")).map((f) => ({ ...f, path: `tables/${f.path}` })), ...walk(join(d, "analysis")).map((f) => ({ ...f, path: `analysis/${f.path}` }))],
    package: existsSync(pkg) ? walk(pkg) : null, zip: gone(() => statSync(`${pkg}.zip`).size, null),
  };
});
