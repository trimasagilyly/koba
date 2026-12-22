/** End-to-end check of every section in a real browser against a production build and an empty workspace.
 *  Needs `npm run build` and Playwright (npm i --no-save playwright && npx playwright install chromium). Usage: node tests/ui/smoke.ts [screenshot-dir] */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer, type AddressInfo } from "node:net";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { preset } from "../../core/presets.ts";
import { runSimulation } from "../../core/sim.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Playwright is an optional tool, not a dependency
const { chromium } = createRequire(import.meta.url)("playwright") as any;
const shots = process.argv[2], home = mkdtempSync(join(tmpdir(), "polisim-ui-"));
const port = await new Promise<number>((r) => { const s = createServer().listen(0, "127.0.0.1", () => { const p = (s.address() as AddressInfo).port; s.close(() => r(p)); }); });
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)], { env: { ...process.env, POLISIM_HOME: home }, stdio: "inherit" });
const url = `http://127.0.0.1:${port}`, raw = (path: string, headers: Record<string, string>, method = "GET") => new Promise<number>((res) => request(`${url}${path}`, { method, headers }, (r) => { r.resume(); res(r.statusCode!); }).end());
let browser, n = 0; const ok = (m: string) => console.log(`ok ${++n} ${m}`);
try {
  for (let i = 0; ; i++) { try { await fetch(url); break; } catch { if (i > 60) throw new Error("server did not start"); await new Promise((r) => setTimeout(r, 250)); } }
  assert.equal(await raw("/api/projects?name=x", {}, "DELETE"), 403); assert.equal(await raw("/api/state", { host: "evil.example" }), 403);
  assert.equal(await raw("/api/files/experiments/..%2F..%2F..%2Fetc%2Fpasswd", {}), 404); assert.equal(await raw("/api/files/datasets/x/manifest.json", {}), 404); ok("server refuses other sites, other hosts and paths outside the results");
  browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }), errors: string[] = [];
  page.setDefaultTimeout(60000); page.on("pageerror", (e: Error) => errors.push(e.message)); page.on("console", (m: { type(): string; text(): string }) => m.type() === "error" && errors.push(m.text()));
  const shot = async (name: string) => { if (shots) await page.screenshot({ path: join(shots, `${name}.png`) }); }, go = (l: string) => page.click(`nav >> text="${l}"`);
  const unnamed = () => page.$$eval("input,select,textarea,button", (els: HTMLInputElement[]) => els.filter((e) => !(e.labels?.length || e.getAttribute("aria-label") || e.getAttribute("placeholder") || e.textContent?.trim())).map((e) => e.outerHTML.slice(0, 120)));

  await page.goto(url); await page.waitForSelector("text=No experiments yet"); ok("home: empty state");
  await go("Market laboratory"); await page.selectOption("select:has-text('Choose a preset')", "tiny"); await page.click("text=Run simulation"); await page.waitForSelector("text=Order book, ten best levels");
  await page.click("button:text-is('Outcomes')"); const digest = (await page.textContent("[data-testid=digest]")).trim(); assert.equal(digest, runSimulation(preset("tiny")).eventDigest); await shot("market-outcomes"); ok(`market: browser and Node give the same event digest (${digest})`);
  await page.click("button:text-is('Replay')"); await page.fill("input[type=range]", "120"); await page.waitForSelector("text=/^120 \\/ 510$/"); await page.click("[aria-label='One step forward']"); await page.waitForSelector("text=/^121 \\/ 510$/"); await page.waitForTimeout(300); await shot("market-replay");
  await page.click("button:text-is('Play')"); await page.waitForFunction(() => /^(1[3-9]|[2-9])\d+ \/ 510$/.test([...document.querySelectorAll("span.nowrap")].map((e) => e.textContent!).find((t) => t.includes("/ 510")) ?? "")); await page.click("button:text-is('Pause')"); ok("market: seek, step and play");
  await page.click("button:text-is('End')"); await page.waitForSelector("text=/^510 \\/ 510$/"); await page.fill("[aria-label='Trading days']", "0"); await page.press("[aria-label='Trading days']", "Enter"); await page.waitForSelector("text=The configuration is invalid"); assert.ok(await page.isDisabled("text=Run simulation")); await page.fill("[aria-label='Trading days']", "1"); await page.press("[aria-label='Trading days']", "Enter"); await page.waitForSelector("text=configuration changed after this run"); ok("market: invalid settings are explained and block the run; stale results are marked");
  await go("Agent laboratory"); await page.click("button:text-is('Fundamentalist')"); await page.waitForSelector("text=Strategy: Fundamentalist"); await page.fill("[aria-label='Institutional: Agents']", "5"); await page.press("[aria-label='Institutional: Agents']", "Enter"); await page.waitForSelector("dd:text-is('65')"); await shot("agents"); ok("agents: population edits reach the engine's endowment");

  await go("Experiment studio"); assert.ok(await page.isDisabled("text=Run experiment")); await page.fill("label:has-text('Hypothesis') textarea", "Interface test. No scientific claim."); await page.fill("label:has-text('Short name') input", "ui-test"); await page.selectOption("label:has-text('Base market') select", "vn-baseline"); await page.fill("[aria-label='Replications']", "6"); await page.press("[aria-label='Replications']", "Enter"); await page.waitForSelector("text=12 runs");
  await page.selectOption("[aria-label='Treatment 1: add a setting']", "rules.lotSize"); await page.fill("[aria-label='Treatment 1: rules.lotSize']", "200"); await page.press("[aria-label='Treatment 1: rules.lotSize']", "Tab"); await page.waitForSelector("text=CONFOUNDED"); await page.click("[aria-label='Remove rules.lotSize']"); await page.waitForSelector("text=12 runs"); ok("experiment: an undeclared difference is refused as confounded");
  await page.click("text=Add factor"); await page.selectOption("[aria-label='factor1 low: add a setting']", "participation.noise"); await page.selectOption("[aria-label='factor1 high: add a setting']", "participation.noise"); await page.fill("[aria-label='factor1 high: participation.noise']", "0.09"); await page.press("[aria-label='factor1 high: participation.noise']", "Tab"); await page.waitForSelector("text=24 runs"); await shot("experiment"); assert.deepEqual(await unnamed(), []); await page.click("text=Run experiment");
  await page.click("nav >> text=Results workbench"); await page.waitForSelector("section .tag:has-text('completed')"); await page.click("button:text-is('Analyse')"); await page.waitForSelector("text=Difference from T+2 13:00"); await shot("results-effects"); ok("experiment: run, monitor and analyse from the interface");
  for (const [tab, text] of [["Conditions", "Interactions in natural units"], ["Distributions", "Relation between two measures"], ["Trader groups", "Mean outcome by trader group"], ["Methods", "multiplicity"]]) { await page.click(`button:text-is('${tab}')`); await page.waitForSelector(`text=${text}`); await page.waitForTimeout(150); await shot(`results-${tab.toLowerCase().replace(" ", "-")}`); }
  await page.click("button:text-is('Runs')"); await page.click("tbody tr >> nth=0"); await page.waitForSelector("text=Full configuration"); await shot("results-run"); ok("results: every view and run drill-down");
  const save = async (sel: string) => { const [d] = await Promise.all([page.waitForEvent("download"), page.click(sel)]); return d.suggestedFilename() as string; };
  await page.click("button:text-is('Effects')"); await page.waitForSelector("text=Effect sizes"); assert.equal(await save(".chart >> text=SVG"), "effects.svg"); assert.equal(await save(".chart >> text=CSV"), "effects.csv"); ok("charts export SVG and CSV");
  await page.click("button:text-is('Re-run and compare 20 runs')"); await page.waitForSelector("text=last comparison: all hashes equal"); ok("results: independent re-run gives equal hashes");
  await go("Research export"); await page.click("text=Build package"); await page.waitForSelector("text=Download ZIP"); assert.match(await save("text=Download ZIP"), /^ui-test-.*\.zip$/); await shot("export"); ok("export: replication package");

  const f = join(home, "synthetic.csv"); let c = 20000, rows = "Ma,Ngay,O,H,L,C,V\n"; for (let i = 0; i < 90; i++) { const o = c; c = Math.round((c * (1 + 0.01 * Math.sin(i * 7.3))) / 10) * 10; rows += `TST,${new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10)},${o},${Math.max(o, c) + 50},${Math.min(o, c) - 50},${c},1000\n`; } writeFileSync(f, rows);
  await go("Data explorer"); await page.click("text=Import data"); await page.setInputFiles("[aria-label='CSV or Parquet file']", f); for (const [k, v] of [["symbol", "Ma"], ["date", "Ngay"], ["open", "O"], ["high", "H"], ["low", "L"], ["close", "C"], ["volume", "V"]]) await page.selectOption(`label.field:has(> span:text-matches('^${k} ', 'i')) select`, v);
  await page.fill("label:has-text('Source') input", "synthetic, interface test"); await page.fill("label:has-text('Licence') input", "none"); await page.click("text=Import and check"); await page.waitForSelector("text=Quality report"); await page.waitForSelector("text=weekend"); await shot("data"); ok("data: import with column mapping; weekend rows are reported");
  await page.click("button:text-is('Run query')"); await page.waitForSelector("pre:has-text('TST')"); await page.fill("[aria-label='Shares outstanding']", "1000000000"); page.once("dialog", (d: { accept(): void }) => d.accept()); await page.click("text=Use in the draft market"); await go("Market laboratory"); await page.waitForSelector("text=unverified securities"); await page.click("text=Run simulation"); await page.waitForSelector("text=Order book, ten best levels"); ok("data: query, and a market built from the imported file");
  await go("Model validation"); await page.waitForSelector("text=No evidence yet"); for (const t of ["Model status and research validity", "Not validated", "Not supported", "Failed tests", "sealed, still independent"]) await page.waitForSelector(`text=${t}`); await shot("validation"); ok("validation: shows what the model may not be used for, and which data are spent");
  await go("Research home"); await page.fill("[aria-label='Project name']", "Dự án thử"); await page.click("text=Save working draft"); await page.click("button:text-is('Open')"); await page.waitForURL("**/experiments"); ok("home: save and reopen a project");
  await go("Research home"); await page.click("text=Light / dark"); await page.waitForTimeout(200); await shot("home-dark"); await go("Results workbench"); await page.waitForSelector("text=Effect sizes"); await page.waitForTimeout(300); await shot("results-dark");
  await page.setViewportSize({ width: 390, height: 844 }); for (const l of ["Research home", "Market laboratory", "Experiment studio", "Results workbench"]) { await go(l); await page.waitForTimeout(400); const w = await page.evaluate(() => document.documentElement.scrollWidth); assert.ok(w <= 390, `${l} overflows at phone width (${w}px)`); } await shot("phone"); ok("narrow screens do not overflow");
  assert.deepEqual(errors, []); ok("no browser errors");
} finally { await browser?.close(); server.kill(); }
