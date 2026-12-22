import { mkdirSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { dir, fail, handle } from "../../lib/server.ts";

const MAX = 512 << 20;
export const POST = handle(async (req) => {
  const name = basename(new URL(req.url).searchParams.get("name") ?? "").replace(/[^\w.-]/g, "_");
  if (!/\.(csv|parquet)$/i.test(name)) fail(400, "only .csv and .parquet files can be imported");
  const buf = Buffer.from(await req.arrayBuffer());
  if (!buf.length || buf.length > MAX) fail(400, "the file is empty or larger than 512 MB; use the command line for larger files");
  const stored = `${Date.now().toString(36)}-${name}`;
  mkdirSync(dir("uploads"), { recursive: true }); writeFileSync(dir("uploads", stored), buf);
  const head = /\.csv$/i.test(name) ? buf.subarray(0, 65536).toString("utf8").replace(/^\uFEFF/, "").split(/\r?\n/)[0].split(",").map((c) => c.trim().replace(/^"|"$/g, "")) : null;
  return { upload: stored, columns: head };
});
