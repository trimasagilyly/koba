// Compares every recomputed run with the published result hash.
import { readFileSync } from "node:fs";
const id = process.argv[2], want = JSON.parse(readFileSync("run_metadata/result_hashes.json", "utf8")) as Record<string, string>;
let bad = 0;
for (const [run, hash] of Object.entries(want)) {
  const got = JSON.parse(readFileSync(`reproduction/experiments/${id}/runs/${run}.json`, "utf8")).result_hash;
  if (got !== hash) { bad++; console.error(`MISMATCH ${run}: ${got} != ${hash}`); }
}
console.log(bad ? `${bad} of ${Object.keys(want).length} runs differ` : `ALL ${Object.keys(want).length} RUNS MATCH`);
process.exitCode = bad ? 1 : 0;
