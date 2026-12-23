"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { METRICS } from "../../core/metricDefs.ts";
import type { ParamDef } from "../../core/paramDefs.ts";
import { AGENT_INFO } from "../../core/paramDefs.ts";
import type { AgentType } from "../../core/config.ts";

export type Tone = "good" | "warn" | "serious" | "crit" | "none";
const ICON: Record<Tone, ReactNode> = {
  good: <path d="M2.5 6.5 5 9l4.5-6" fill="none" stroke="var(--good)" strokeWidth="2" />, warn: <><path d="M6 1 11.5 11H.5z" fill="var(--warn)" /><path d="M6 4.5v3M6 8.6v1.2" stroke="#191919" strokeWidth="1.3" /></>,
  serious: <><circle cx="6" cy="6" r="5" fill="var(--serious)" /><path d="M6 3v3.5M6 8v1.3" stroke="#191919" strokeWidth="1.4" /></>, crit: <><circle cx="6" cy="6" r="5.3" fill="var(--crit)" /><path d="m4 4 4 4m0-4L4 8" stroke="#fff" strokeWidth="1.5" /></>, none: <circle cx="6" cy="6" r="4" fill="none" stroke="var(--ink-2)" strokeWidth="1.5" />,
};
export const Tag = ({ tone, children }: { tone: Tone; children: ReactNode }) => <span className="tag"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>{ICON[tone]}</svg>{children}</span>;
export const stateTone = (s?: string): Tone => (s === "completed" ? "good" : s === "failed" || s === "completed_with_failures" ? "crit" : s === "cancelled" || s === "interrupted" ? "warn" : "none");
export const StateTag = ({ s }: { s?: string }) => <Tag tone={stateTone(s)}>{(s ?? "not started").replaceAll("_", " ")}</Tag>;
export const dataTone = (s: string): Tone => (s === "validated" || s === "attested" ? "good" : s === "unverified" ? "warn" : "none");

/** A term with its definition on hover and keyboard focus. */
export function Def({ children, text }: { children: ReactNode; text: string }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null), id = useId();
  const show = (e: { currentTarget: HTMLElement }) => { const r = e.currentTarget.getBoundingClientRect(); setAt({ x: Math.max(8, Math.min(r.left, innerWidth - 336)), y: r.bottom + 100 > innerHeight ? r.top - 8 : r.bottom + 6 }); };
  return <><span className="def" tabIndex={0} aria-describedby={id} onMouseEnter={show} onFocus={show} onMouseLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={(e) => e.key === "Escape" && setAt(null)}>{children}</span>
    <span id={id} hidden={!at} role="tooltip" className="popup" style={at ? { left: at.x, top: at.y, transform: at.y > innerHeight - 110 ? "translateY(-100%)" : undefined } : undefined}>{text}</span></>;
}
export const metricLabel = (k: string) => { const [b, s] = k.split("."); return (METRICS[b]?.label ?? k) + (s ? `: ${AGENT_INFO[s as AgentType]?.label ?? s}` : ""); };
export const metricUnit = (k: string) => METRICS[k.split(".")[0]]?.unit ?? "";
export const Metric = ({ k }: { k: string }) => { const d = METRICS[k.split(".")[0]]; return <Def text={d ? `${d.definition} Unit: ${d.unit}.` : k}>{metricLabel(k)}</Def>; };

export function Panel({ title, actions, children, flush, height, id }: { title: ReactNode; actions?: ReactNode; children: ReactNode; flush?: boolean; height?: number; id?: string }) {
  return <section className="panel" id={id}><header><h2>{title}</h2><span className="grow" />{actions}</header><div className={flush ? "flush" : "body"} style={height ? { maxHeight: height, overflow: "auto" } : undefined} tabIndex={height ? 0 : undefined}>{children}</div></section>;
}
export const Head = ({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) => <div className="head"><h1>{title}</h1><span className="grow" />{actions}<p><span>{children}</span></p></div>;
export const Note = ({ tone = "", children }: { tone?: "" | "warn" | "crit" | "good"; children: ReactNode }) => <div className={`note ${tone}`} role={tone === "crit" ? "alert" : undefined}>{children}</div>;
export const Seg = <T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) => <span className="seg" role="group" aria-label={label}>{options.map(([v, l]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}</span>;
export const Field = ({ label, unit, hint, children }: { label: string; unit?: string; hint?: string; children: ReactNode }) => <label className="field"><span>{hint ? <Def text={hint}>{label}</Def> : label}{unit && <i> ({unit})</i>}</span>{children}</label>;

/** Horizontal split with a draggable, keyboard-operable divider. The width is remembered per `id`. */
export function Split({ id, initial, left, right }: { id: string; initial: number; left: ReactNode; right: ReactNode }) {
  const [w, setW] = useState(initial), drag = useRef<{ x: number; w: number } | null>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => { const t = setTimeout(() => { const v = Number(localStorage.getItem(`split.${id}`)); if (v) setW(v); }); return () => clearTimeout(t); }, [id]);
  const put = (v: number) => { const max = (box.current?.clientWidth ?? 1200) - 280, n = Math.round(Math.max(220, Math.min(max, v))); setW(n); localStorage.setItem(`split.${id}`, String(n)); };
  return <div className="split" ref={box}><div className="pane" style={{ width: w }}>{left}</div>
    <div className="grip" role="separator" aria-orientation="vertical" aria-label="Resize panels" aria-valuenow={w} aria-valuemin={220} aria-valuemax={1600} tabIndex={0}
      onPointerDown={(e) => { drag.current = { x: e.clientX, w }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => drag.current && put(drag.current.w + e.clientX - drag.current.x)} onPointerUp={() => { drag.current = null; }}
      onKeyDown={(e) => { if (e.key === "ArrowLeft") put(w - 24); if (e.key === "ArrowRight") put(w + 24); }} />
    <div className="pane">{right}</div></div>;
}

/** Number box that commits only valid input and shows stored values in display units. */
export function NumInput({ value, scale = 1, nullable, onCommit, label }: { value: number | null; scale?: number; nullable?: boolean; onCommit: (v: number | null) => void; label: string }) {
  const shown = value === null ? "" : String(+(value * scale).toPrecision(12)), [edit, setEdit] = useState<string | null>(null);
  const text = edit ?? shown, n = Number(text), ok = text.trim() === "" ? !!nullable : Number.isFinite(n);
  const commit = () => { if (edit !== null && ok && edit !== shown) onCommit(edit.trim() === "" ? null : +(n / scale).toPrecision(12)); setEdit(null); };
  return <input inputMode="decimal" aria-label={label} aria-invalid={!ok} value={text} placeholder={nullable ? "none" : undefined} onChange={(e) => setEdit(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEdit(null); }} />;
}
export function ParamField({ d, value, onChange }: { d: ParamDef; value: unknown; onChange: (v: unknown) => void }) {
  if (d.toggle) return <div className="field"><span>&nbsp;</span><label className="check"><input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} /><Def text={`${d.definition} [${d.path}]`}>{d.label}</Def></label></div>;
  return <div className="field"><span><Def text={`${d.definition} [${d.path}]`}>{d.label}</Def><i> ({d.unit})</i></span>
    {d.options ? <select aria-label={d.label} value={String(value)} onChange={(e) => onChange(e.target.value)}>{d.options.map((o) => <option key={o}>{o}</option>)}</select>
      : typeof value === "string" ? <input type="date" aria-label={d.label} value={value} onChange={(e) => e.target.value && onChange(e.target.value)} />
        : <NumInput label={d.label} value={value as number | null} scale={d.scale} nullable={d.nullable} onCommit={onChange} />}</div>;
}

export interface Col<R> { key: string; head: ReactNode; cell: (r: R) => ReactNode; sort?: (r: R) => number | string | null; n?: boolean }
export function Table<R>({ rows, cols, rowKey, onPick, picked, tight, initialSort, label }: { rows: R[]; cols: Col<R>[]; rowKey: (r: R, i: number) => string; onPick?: (r: R) => void; picked?: string | null; tight?: boolean; initialSort?: [string, 1 | -1]; label: string }) {
  const [sort, setSort] = useState<[string, 1 | -1] | null>(initialSort ?? null), c = sort && cols.find((x) => x.key === sort[0]);
  const list = c?.sort ? [...rows].sort((a, b) => { const x = c.sort!(a), y = c.sort!(b); if (x === null || Number.isNaN(x)) return 1; if (y === null || Number.isNaN(y)) return -1; return (x < y ? -1 : x > y ? 1 : 0) * sort![1]; }) : rows;
  return <table className={tight ? "tight" : undefined} aria-label={label}><thead><tr>{cols.map((x) => <th key={x.key} className={x.n ? "n" : undefined} aria-sort={sort?.[0] === x.key ? (sort[1] > 0 ? "ascending" : "descending") : undefined}>{x.sort ? <button type="button" onClick={() => setSort(sort?.[0] === x.key ? [x.key, sort[1] > 0 ? -1 : 1] : [x.key, x.n ? -1 : 1])}>{x.head}{sort?.[0] === x.key ? (sort[1] > 0 ? " ↑" : " ↓") : ""}</button> : x.head}</th>)}</tr></thead>
    <tbody>{list.map((r, i) => { const k = rowKey(r, i); return <tr key={k} className={onPick ? "pick" : undefined} aria-selected={onPick ? k === picked : undefined} tabIndex={onPick ? 0 : undefined} onClick={onPick && (() => onPick(r))} onKeyDown={onPick && ((e) => { if (e.key === "Enter" && e.target === e.currentTarget) onPick(r); })}>{cols.map((x) => <td key={x.key} className={x.n ? "n" : undefined}>{x.cell(r)}</td>)}</tr>; })}</tbody></table>;
}

/** Button around an async action; shows progress and any error next to it. */
export function Action({ run, children, primary, small, disabled, title }: { run: () => Promise<unknown> | unknown; children: ReactNode; primary?: boolean; small?: boolean; disabled?: boolean; title?: string }) {
  const [s, set] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  return <><button type="button" title={title} className={`btn${primary ? " primary" : ""}${small ? " small" : ""}`} disabled={disabled || s.busy} onClick={async () => { set({ busy: true, error: null }); try { await run(); set({ busy: false, error: null }); } catch (e) { set({ busy: false, error: (e as Error).message }); } }}>{children}</button>{s.error && <span role="alert" className="tag" style={{ whiteSpace: "pre-wrap" }}><Tag tone="crit">{""}</Tag>{s.error}</span>}</>;
}
