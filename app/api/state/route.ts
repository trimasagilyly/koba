import { existsSync, readdirSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { ENGINE_VERSION } from "../../../core/version.ts";
import * as store from "../../../experiments/store.ts";
import { dir, handle, listDirs, listJobs, pythonState } from "../../lib/server.ts";
import type { AppState, Calibration, Dataset, Project } from "../../lib/types.ts";

export const dynamic = "force-dynamic";
const all = <T,>(root: string, file: string) => listDirs(dir(root)).filter((d) => existsSync(dir(root, d, file))).map((d) => store.readJson<T>(dir(root, d, file)));
export const GET = handle((): AppState => {
  const pd = dir("projects"), plans = join(store.REPO, "research/plans");
  return {
    engine: ENGINE_VERSION, workspace: store.home(), python: pythonState(), cores: availableParallelism(), experiments: store.listExperiments(),
    datasets: all<Dataset>("datasets", "manifest.json").sort((a, b) => b.imported_at.localeCompare(a.imported_at)),
    calibrations: all<Calibration>("calibrations", "result.json").sort((a, b) => b.created_at.localeCompare(a.created_at)),
    jobs: listJobs(), plans: existsSync(plans) ? readdirSync(plans).filter((f) => f.endsWith(".json")) : [],
    projects: existsSync(pd) ? readdirSync(pd).filter((f) => f.endsWith(".json")).map((f) => { const { name, savedAt, note } = store.readJson<Project>(join(pd, f)); return { name, savedAt, note }; }).sort((a, b) => b.savedAt.localeCompare(a.savedAt)) : [],
  };
});
