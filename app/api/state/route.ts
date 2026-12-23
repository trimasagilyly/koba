import { existsSync, readdirSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { ENGINE_VERSION } from "../../../core/version.ts";
import * as store from "../../../experiments/store.ts";
import { dir, handle, listDirs, listJobs, pythonState } from "../../lib/server.ts";
import type { AppState, Calibration, Calibration2, Dataset, Project, Validity } from "../../lib/types.ts";

export const dynamic = "force-dynamic";
const all = <T,>(root: string, file: string) => listDirs(dir(root)).filter((d) => existsSync(dir(root, d, file))).map((d) => store.readJson<T>(dir(root, d, file)));
/** Model status and holdout registry come from the repository, so they show in an empty workspace too. */
function validity(): Validity | null {
  const at = (f: string) => join(store.REPO, "research", f);
  if (!existsSync(at("model_status.json"))) return null;
  type Entry = { event: string; family: string; start: string; end: string; purpose: string };
  const led = readFileSync(at("registry/ledger.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as Entry), sealed = store.readJson<{ sealed: { id: string; family: string; start: string; end: string; role?: string }[] }>(at("registry/windows.json")).sealed;
  const seen = new Map<string, Validity["windows"][number]>();
  for (const e of led) if (e.event === "evaluation" || e.event === "development") { const k = `${e.family}${e.start}${e.end}`; if (!seen.has(k) || e.event === "evaluation") seen.set(k, { family: e.family, start: e.start, end: e.end, state: e.event === "evaluation" ? "spent" : "used for development", purpose: e.purpose }); }
  for (const w of sealed) if (!led.some((e) => e.event === "evaluation" && e.family === w.family && e.start === w.start && e.end === w.end)) seen.set(w.id, { family: w.family, start: w.start, end: w.end, state: "sealed", purpose: w.role ?? "" });
  return { ...store.readJson<Omit<Validity, "windows">>(at("model_status.json")), windows: [...seen.values()].sort((a, b) => a.family.localeCompare(b.family) || a.start.localeCompare(b.start)) };
}
export const GET = handle((): AppState => {
  const cal = all<Calibration | Calibration2>("calibrations", "result.json").sort((a, b) => b.created_at.localeCompare(a.created_at)), pd = dir("projects"), plans = join(store.REPO, "research/plans");
  return {
    engine: ENGINE_VERSION, workspace: store.home(), python: pythonState(), cores: availableParallelism(), experiments: store.listExperiments(),
    datasets: all<Dataset>("datasets", "manifest.json").sort((a, b) => b.imported_at.localeCompare(a.imported_at)),
    calibrations: cal.filter((c): c is Calibration => !("tests" in c)), calibrations2: cal.filter((c): c is Calibration2 => "tests" in c), validity: validity(),
    jobs: listJobs(), plans: existsSync(plans) ? readdirSync(plans).filter((f) => f.endsWith(".json") && ["parameters", "models"].some((k) => k in store.readJson<object>(join(plans, f)))) : [],
    projects: existsSync(pd) ? readdirSync(pd).filter((f) => f.endsWith(".json")).map((f) => { const { name, savedAt, note } = store.readJson<Project>(join(pd, f)); return { name, savedAt, note }; }).sort((a, b) => b.savedAt.localeCompare(a.savedAt)) : [],
  };
});
