import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, extname, sep } from "node:path";
import { dir, fail, handle } from "../../../lib/server.ts";

const TYPES: Record<string, string> = { ".svg": "image/svg+xml", ".json": "application/json", ".csv": "text/csv; charset=utf-8", ".pdf": "application/pdf", ".md": "text/plain; charset=utf-8", ".tex": "text/plain; charset=utf-8", ".zip": "application/zip" };
/** Read-only access to results inside the workspace; never outside it. */
export const GET = handle(async (req, ctx: { params: Promise<{ path: string[] }> }) => {
  const parts = (await ctx.params).path.map(decodeURIComponent);
  if (!["experiments", "exports", "calibrations", "projects"].includes(parts[0])) fail(404, "not found");
  const p = dir(...parts);
  if (!existsSync(p) || !statSync(p).isFile() || !realpathSync(p).startsWith(realpathSync(dir()) + sep)) fail(404, "not found");
  const h: Record<string, string> = { "content-type": TYPES[extname(p)] ?? "application/octet-stream", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox", "x-content-type-options": "nosniff" };
  if (new URL(req.url).searchParams.has("download")) h["content-disposition"] = `attachment; filename="${basename(p).replace(/[^\w.-]/g, "_")}"`;
  return new Response(new Uint8Array(readFileSync(p)), { headers: h });
});
