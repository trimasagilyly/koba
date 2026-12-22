"use client";
import { useState } from "react";
import { validateConfig, type Shock, type SimConfig } from "../../core/config.ts";
import { PRESETS, SETTLEMENT, preset, type SettlementPreset } from "../../core/presets.ts";
import { download, draft, replaceConfig, setConfig, useStore } from "../lib/client.ts";
import { Def, Field, Note, NumInput, Panel, Tag } from "./ui.tsx";

export function ConfigSource() {
  const cfg = useStore(draft).config, [err, setErr] = useState<string | null>(null);
  const open = async (f?: File) => { if (!f) return; try { const c = JSON.parse(await f.text()) as SimConfig, e = validateConfig(c); if (e.length) throw new Error(e.slice(0, 3).join("; ")); replaceConfig(c); setErr(null); } catch (e) { setErr((e as Error).message); } };
  return <Panel title="Draft market" actions={<button type="button" className="btn small" onClick={() => download(`${cfg.name}.json`, JSON.stringify(cfg, null, 1), "application/json")}>Save as file</button>}><div className="stack" style={{ gap: 8 }}>
    <Field label="Start from"><select value="" onChange={(e) => { if (e.target.value) replaceConfig(preset(e.target.value)); }}><option value="">Choose a preset to replace the draft</option>{Object.entries(PRESETS).map(([k, p]) => <option key={k} value={k}>{p.title}</option>)}</select></Field>
    <Field label="Or open a configuration file"><input type="file" accept=".json" onChange={(e) => void open(e.target.files?.[0])} /></Field>{err && <Note tone="crit">{err}</Note>}
    <p className="muted small">{cfg.name}: {cfg.universe.securities.length} securities ({cfg.universe.source}).</p></div></Panel>;
}
const LABEL: Record<SettlementPreset, string> = { T2_1300: "T+2, usable from 13:00 (current practice)", T3_open: "Usable from the T+3 open (before Aug 2022)", T1_open: "T+1 open (hypothetical)", T0: "Immediate, T+0 (hypothetical)" };
export function SettlementField({ cfg }: { cfg: SimConfig }) {
  const now = JSON.stringify(cfg.rules.settlement), k = (Object.keys(LABEL) as SettlementPreset[]).find((x) => JSON.stringify(SETTLEMENT[x]) === now), hyp = k === "T0" || k === "T1_open";
  return <div className="stack" style={{ gap: 8 }}><Field label="Securities and cash become usable" hint="Bought shares cannot be sold, and sale proceeds cannot be spent, before this time. Trades are otherwise unaffected."><select value={k ?? "custom"} onChange={(e) => { if (e.target.value !== "custom") setConfig({ "rules.settlement": SETTLEMENT[e.target.value as SettlementPreset] }); }}>{Object.entries(LABEL).map(([x, l]) => <option key={x} value={x}>{l}</option>)}{!k && <option value="custom">Custom</option>}</select></Field>
    {(["securities", "cash"] as const).map((x) => <div className="row" key={x} style={{ flexWrap: "nowrap" }}><span className="nowrap" style={{ width: 72 }}>{x === "securities" ? "Shares: T+" : "Cash: T+"}</span><NumInput label={`${x} lag in days`} value={cfg.rules.settlement[x].lagDays} onCommit={(v) => setConfig({ [`rules.settlement.${x}.lagDays`]: v })} /><select aria-label={`${x} available at`} value={cfg.rules.settlement[x].availableAt} onChange={(e) => setConfig({ [`rules.settlement.${x}.availableAt`]: e.target.value })}>{[...new Set(["open", "13:00", cfg.rules.settlement[x].availableAt])].map((t) => <option key={t}>{t}</option>)}</select></div>)}
    {hyp && <Tag tone="warn">Not a permitted practice for Vietnamese cash equities</Tag>}</div>;
}
export function ShockEditor({ cfg }: { cfg: SimConfig }) {
  const set = (s: Shock[]) => setConfig({ shocks: s }), up = (i: number, o: Partial<Shock>) => set(cfg.shocks.map((x, k) => (k === i ? { ...x, ...o } : x)));
  return <div className="stack" style={{ gap: 8 }}>{cfg.shocks.map((k, i) => <div key={i} className="form" style={{ "--min": "85px", borderBottom: "1px solid var(--line)", paddingBottom: 8 } as React.CSSProperties}>
    <Field label="Type"><select value={k.kind} onChange={(e) => up(i, { kind: e.target.value as Shock["kind"], size: e.target.value === "liquidity" ? 0.5 : -0.03 })}><option value="fundamental">value change</option><option value="liquidity">depth removed</option></select></Field><Field label="Day"><NumInput label="Day, first is 0" value={k.day} onCommit={(v) => up(i, { day: v ?? 0 })} /></Field><Field label="Time"><input type="time" value={k.time} onChange={(e) => e.target.value && up(i, { time: e.target.value })} /></Field>
    <Field label="Size" unit="%"><NumInput label="Size in percent" scale={100} value={k.size} onCommit={(v) => up(i, { size: v ?? 0 })} /></Field><Field label="Security"><select value={k.symbol ?? ""} onChange={(e) => { const { symbol: _, ...rest } = k; set(cfg.shocks.map((x, j) => (j === i ? (e.target.value ? { ...rest, symbol: e.target.value } : rest) : x))); }}><option value="">all</option>{cfg.universe.securities.map((s) => <option key={s.symbol}>{s.symbol}</option>)}</select></Field><button type="button" className="btn" onClick={() => set(cfg.shocks.filter((_, j) => j !== i))}>Remove</button></div>)}
    <div className="row"><button type="button" className="btn" onClick={() => set([...cfg.shocks, { day: 0, time: "10:00", kind: "fundamental", size: -0.03 }])}>Add shock</button><Def text="Shocks are external events you impose. A value change moves the latent fundamental value; depth removed cancels a random fraction of resting orders.">What is a shock?</Def></div></div>;
}
export function SecuritiesEditor({ cfg }: { cfg: SimConfig }) {
  const list = cfg.universe.securities, put = (l: SimConfig["universe"]["securities"]) => setConfig({ "universe.securities": l, "risk.watchlistSize": Math.max(1, Math.min(cfg.risk.watchlistSize, l.length)) }), up = (i: number, k: string, v: unknown) => put(list.map((s, j) => (j === i ? { ...s, [k]: v } : s)));
  if (cfg.universe.status !== "synthetic") return <p className="muted small">These securities come from dataset {cfg.universe.datasetId}. They are changed in the data explorer, so that the link to the data stays true.</p>;
  return <div className="stack" style={{ gap: 8 }}>{list.map((s, i) => <div key={i} className="form" style={{ "--min": "85px", borderBottom: "1px solid var(--line)", paddingBottom: 8 } as React.CSSProperties}>
    <Field label="Symbol"><input value={s.symbol} onChange={(e) => up(i, "symbol", e.target.value.toUpperCase())} /></Field><Field label="Price" unit="VND"><NumInput label="Initial price" value={s.initialPrice} onCommit={(v) => up(i, "initialPrice", v)} /></Field><Field label="Shares"><NumInput label="Shares outstanding" value={s.sharesOutstanding} onCommit={(v) => up(i, "sharesOutstanding", v)} /></Field>
    <Field label="Daily vol." unit="%"><NumInput label="Daily volatility" scale={100} value={s.dailyVol} onCommit={(v) => up(i, "dailyVol", v)} /></Field><Field label="Corr."><NumInput label="Market correlation" value={s.marketCorr} onCommit={(v) => up(i, "marketCorr", v)} /></Field>{list.length > 1 && <button type="button" className="btn" onClick={() => put(list.filter((_, j) => j !== i))}>Remove</button>}</div>)}
    <div><button type="button" className="btn" onClick={() => { let n = list.length + 1; while (list.some((s) => s.symbol === `SYN${n}`)) n++; put([...list, { ...list[list.length - 1], symbol: `SYN${n}` }]); }}>Add synthetic security</button></div></div>;
}
