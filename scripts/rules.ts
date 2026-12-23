/** Writes the rule table of docs/PRIMARY_RULES_VERIFICATION.md from RULE_RECORDS. `--check` only compares. */
import { readFileSync, writeFileSync } from "node:fs";
import { RULE_RECORDS } from "../core/presets.ts";

const T = { "primary-text": "legal text read", "official-summary": "exchange document read", secondary: "**secondary only**", unverified: "**NOT VERIFIED**", assumption: "**assumption**", hypothetical: "**HYPOTHETICAL**" }, file = new URL("../docs/PRIMARY_RULES_VERIFICATION.md", import.meta.url), cell = (x: string) => x.replaceAll("|", "\\|");
const rows = RULE_RECORDS.map((r) => `| ${[r.id, r.market, cell(r.label), T[r.status], r.from ?? (r.to ? "?" : "n/a"), r.to ?? (r.from ? "today" : "n/a"), r.url ? `[${cell(r.source)}](${r.url})` : cell(r.source), r.used ? "yes" : "no", cell(r.note)].join(" | ")} |`);
const table = `<!-- rules:start -->\n| Rule | Market | Content | Status | From | To | Source | In presets | Note |\n|---|---|---|---|---|---|---|---|---|\n${rows.join("\n")}\n<!-- rules:end -->`;
const old = readFileSync(file, "utf8"), text = old.replace(/<!-- rules:start -->[\s\S]*<!-- rules:end -->/, () => table);
if (process.argv.includes("--check")) { if (old !== text) { console.error("docs/PRIMARY_RULES_VERIFICATION.md is out of date: run node scripts/rules.ts"); process.exitCode = 1; } } else writeFileSync(file, text);
