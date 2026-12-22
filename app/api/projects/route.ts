import { rmSync } from "node:fs";
import * as store from "../../../experiments/store.ts";
import { dir, fail, handle } from "../../lib/server.ts";
import type { Project } from "../../lib/types.ts";

const file = (name: string) => { const s = name.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); return s ? dir("projects", `${s}.json`) : fail(400, "give the project a name"); };
export const GET = handle((req) => { const p = file(new URL(req.url).searchParams.get("name") ?? ""); try { return store.readJson<Project>(p); } catch { return fail(404, "no such project"); } });
export const POST = handle(async (req) => { const p = (await req.json()) as Project; const v = { name: p.name.trim(), note: p.note ?? "", config: p.config, spec: p.spec, savedAt: new Date().toISOString() }; store.writeJson(file(v.name), v); return v; });
export const DELETE = handle((req) => { rmSync(file(new URL(req.url).searchParams.get("name") ?? ""), { force: true }); return { ok: true }; });
