"use client";
import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { csv, download, num } from "../lib/client.ts";

export const COLORS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)", "var(--s7)", "var(--s8)"];
export interface Data { head: string[]; rows: unknown[][] }

function useWidth() {
  const ref = useRef<HTMLDivElement>(null), [w, setW] = useState(600);
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(Math.max(200, Math.round(e.contentRect.width)))); if (ref.current) o.observe(ref.current); return () => o.disconnect(); }, []);
  return [ref, w] as const;
}
export function ticks(lo: number, hi: number, n = 5): number[] {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / n, m = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].find((k) => k * m >= raw)! * m, out = [];
  for (let i = Math.ceil(lo / s - 1e-9); i * s <= hi + s * 1e-9; i++) out.push(+(i * s).toPrecision(12));
  return out;
}
const pad = (lo: number, hi: number): [number, number] => { if (!Number.isFinite(lo)) return [0, 1]; const d = hi - lo || Math.abs(hi) * 0.02 || 1; return [lo - d * 0.05, hi + d * 0.05]; };
const range = (v: Iterable<number>) => { let lo = Infinity, hi = -Infinity; for (const x of v) if (Number.isFinite(x)) { if (x < lo) lo = x; if (x > hi) hi = x; } return [lo, hi] as const; };

/** Title, legend, data table, CSV and SVG export shared by every chart. */
export function Frame({ title, legend, data, children, file }: { title: ReactNode; legend?: { label: string; color: string; square?: boolean }[]; data: () => Data; children: ReactNode; file: string }) {
  const [table, setTable] = useState(false), ref = useRef<HTMLDivElement>(null), d = table ? data() : null;
  const svg = () => {
    const el = ref.current?.querySelector("svg.plot"); if (!el) return;
    const c = el.cloneNode(true) as SVGSVGElement, css = getComputedStyle(document.documentElement), r = el.getBoundingClientRect();
    c.setAttribute("xmlns", "http://www.w3.org/2000/svg"); c.setAttribute("viewBox", `0 0 ${r.width} ${r.height}`); c.setAttribute("width", String(r.width)); c.setAttribute("height", String(r.height)); c.querySelectorAll("[data-hover]").forEach((x) => x.remove());
    const style = document.createElementNS("http://www.w3.org/2000/svg", "style"); style.textContent = "text{font:11px sans-serif;fill:var(--ink-2)} text.ink{fill:var(--ink)}"; c.prepend(style);
    download(`${file}.svg`, new XMLSerializer().serializeToString(c).replace(/var\((--[\w-]+)\)/g, (_, k: string) => css.getPropertyValue(k).trim()), "image/svg+xml");
  };
  return <figure className="chart" style={{ margin: 0 }} ref={ref}>
    <div className="row" style={{ marginBottom: 4 }}><figcaption style={{ fontWeight: 600, fontSize: 12 }}>{title}</figcaption><span style={{ flex: 1 }} />
      <button type="button" className="btn small quiet" aria-pressed={table} onClick={() => setTable(!table)}>{table ? "Chart" : "Table"}</button><button type="button" className="btn small quiet" onClick={() => { const x = data(); download(`${file}.csv`, csv(x.head, x.rows), "text/csv"); }}>CSV</button>{!table && <button type="button" className="btn small quiet" onClick={svg}>SVG</button>}</div>
    {legend && legend.length > 1 && !table && <div className="legend">{legend.map((l) => <span key={l.label}><i className={l.square ? "sq" : undefined} style={{ background: l.color }} />{l.label}</span>)}</div>}
    {d ? <div style={{ maxHeight: 260, overflow: "auto" }} tabIndex={0}><table className="tight"><thead><tr>{d.head.map((h, i) => <th key={i} className={i ? "n" : undefined}>{h}</th>)}</tr></thead><tbody>{d.rows.slice(0, 400).map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={j ? "n" : undefined}>{typeof v === "number" ? num(v, 6) : String(v ?? "–")}</td>)}</tr>)}</tbody></table>{d.rows.length > 400 && <p className="muted small">First 400 of {d.rows.length} rows. The CSV holds all of them.</p>}</div> : children}
  </figure>;
}

export interface Series { label: string; color: string; y: (number | null)[]; dash?: boolean; width?: number }
/** Line chart over an ordered axis. Gaps stay gaps. Long series are thinned for drawing only (first, min, max, last per pixel column). */
export function LineChart({ x, series, height = 180, unit = "", title, file, marks, zero, fmt = (v: number) => num(v, 5), onPick }: { x: string[]; series: Series[]; height?: number; unit?: string; title: ReactNode; file: string; marks?: { i: number; label: string }[]; zero?: boolean; fmt?: (v: number) => string; onPick?: (i: number) => void }) {
  const [ref, w] = useWidth(), [hover, setHover] = useState<number | null>(null), n = x.length, L = 56, R = 10, T = 8, B = 20, W = w - L - R, H = height - T - B;
  const { d, lo, hi } = useMemo(() => {
    const [a, b] = range((function* () { if (zero) yield 0; for (const s of series) for (const v of s.y) if (v !== null) yield v; })()), [lo, hi] = zero && a === 0 ? [0, (b || 1) * 1.05] : pad(a, b);
    const px = (i: number) => L + (n < 2 ? W / 2 : (i / (n - 1)) * W), py = (v: number) => T + H - ((v - lo) / (hi - lo)) * H;
    const d = series.map((s) => {
      let out = "", pen = false; const step = Math.max(1, Math.floor(n / Math.max(1, W)));
      const put = (i: number) => { const v = s.y[i]; if (v === null || v === undefined || !Number.isFinite(v)) { pen = false; return; } out += `${pen ? "L" : "M"}${px(i).toFixed(1)} ${py(v).toFixed(1)}`; pen = true; };
      for (let i = 0; i < n; i += step) { if (step === 1) { put(i); continue; } let mn = i, mx = i; for (let k = i; k < Math.min(n, i + step); k++) { if ((s.y[k] ?? NaN) < (s.y[mn] ?? NaN)) mn = k; if ((s.y[k] ?? NaN) > (s.y[mx] ?? NaN)) mx = k; } for (const k of [...new Set([i, mn, mx])].sort((p, q) => p - q)) put(k); }
      return out;
    });
    return { d, lo, hi };
  }, [series, n, W, H, zero]);
  const py = (v: number) => T + H - ((v - lo) / (hi - lo)) * H, px = (i: number) => L + (n < 2 ? W / 2 : (i / (n - 1)) * W);
  const at = (e: PointerEvent) => Math.max(0, Math.min(n - 1, Math.round(((e.nativeEvent.offsetX - L) / W) * (n - 1))));
  const xt = [...new Set(n < 2 ? [0] : Array.from({ length: Math.max(2, Math.min(6, Math.floor(W / 110))) }, (_, i, a = Math.max(2, Math.min(6, Math.floor(W / 110)))) => Math.round((i / (a - 1)) * (n - 1))))];
  return <Frame title={title} file={file} legend={series} data={() => ({ head: ["x", ...series.map((s) => s.label)], rows: x.map((v, i) => [v, ...series.map((s) => s.y[i])]) })}>
    <div ref={ref} style={{ position: "relative" }}>
      <svg className="plot" height={height} width={w} role="img" aria-label={typeof title === "string" ? title : file} onPointerMove={(e) => n && setHover(at(e))} onPointerLeave={() => setHover(null)} onClick={onPick && hover !== null ? () => onPick(hover) : undefined} style={onPick ? { cursor: "pointer" } : undefined}>
        {ticks(lo, hi, Math.max(2, Math.floor(H / 34))).map((v) => <g key={v}><line x1={L} x2={L + W} y1={py(v)} y2={py(v)} stroke="var(--grid)" /><text x={L - 6} y={py(v) + 4} textAnchor="end">{fmt(v)}</text></g>)}
        {n > 0 && xt.map((i, k) => <text key={i} x={px(i)} y={height - 5} textAnchor={k === 0 ? "start" : k === xt.length - 1 ? "end" : "middle"}>{x[i]}</text>)}
        {marks?.map((m) => <g key={m.label}><line x1={px(m.i)} x2={px(m.i)} y1={T} y2={T + H} stroke="var(--ink-2)" /><text x={px(m.i) + 4} y={T + 9}>{m.label}</text></g>)}
        {d.map((p, i) => <path key={series[i].label} d={p} fill="none" stroke={series[i].color} strokeWidth={series[i].width ?? 2} strokeDasharray={series[i].dash ? "5 3" : undefined} strokeLinejoin="round" />)}
        {hover !== null && hover < n && <g data-hover><line x1={px(hover)} x2={px(hover)} y1={T} y2={T + H} stroke="var(--ink-2)" />{series.map((s) => { const v = s.y[hover]; return v !== null && Number.isFinite(v) ? <circle key={s.label} cx={px(hover)} cy={py(v)} r={4} fill={s.color} stroke="var(--panel)" strokeWidth={2} /> : null; })}</g>}
      </svg>
      {hover !== null && hover < n && <div className="tip" style={{ top: 6, ...(px(hover) > w / 2 ? { right: w - px(hover) + 10 } : { left: px(hover) + 10 }) }}><b>{x[hover]}</b>{series.map((s) => <div key={s.label}><span><i style={{ background: s.color }} />{s.label}</span><span>{s.y[hover] === null || !Number.isFinite(s.y[hover]!) ? "none" : `${fmt(s.y[hover]!)} ${unit}`}</span></div>)}</div>}
    </div></Frame>;
}

/** Cumulative resting volume by price. */
export function DepthChart({ bids, asks, height = 190 }: { bids: { price: number; qty: number }[]; asks: { price: number; qty: number }[]; height?: number }) {
  const [ref, w] = useWidth(), L = 56, R = 10, T = 8, B = 20, W = w - L - R, H = height - T - B, [hover, setHover] = useState<number | null>(null);
  const cum = (l: { price: number; qty: number }[]) => { let q = 0; return l.slice(0, 25).map((x) => ({ p: x.price, q: (q += x.qty) })); }, b = cum(bids), a = cum(asks), all = [...b, ...a];
  const [lo, hi] = pad(...range(all.map((x) => x.p))), top = Math.max(1, ...all.map((x) => x.q)) * 1.05, px = (p: number) => L + ((p - lo) / (hi - lo || 1)) * W, py = (q: number) => T + H - (q / top) * H;
  const area = (l: { p: number; q: number }[], edge: number) => (l.length ? `M${px(l[0].p)} ${py(0)}` + l.map((x, i) => `L${px(x.p)} ${py(i ? l[i - 1].q : 0)}L${px(x.p)} ${py(x.q)}`).join("") + `L${edge} ${py(l[l.length - 1].q)}L${edge} ${py(0)}Z` : "");
  const at = hover === null ? null : lo + ((hover - L) / W) * (hi - lo), hit = at === null ? null : [b.filter((x) => x.p >= at).pop(), a.filter((x) => x.p <= at).pop()];
  return <Frame title="Cumulative depth" file="depth" legend={[{ label: "Bids", color: "var(--buy)", square: true }, { label: "Asks", color: "var(--sell)", square: true }]} data={() => ({ head: ["side", "price", "cumulative shares"], rows: [...b.map((x) => ["bid", x.p, x.q]), ...a.map((x) => ["ask", x.p, x.q])] })}>
    <div ref={ref} style={{ position: "relative" }}>{all.length ? <svg className="plot" width={w} height={height} role="img" aria-label="Cumulative depth by price" onPointerMove={(e) => setHover(Math.max(L, Math.min(L + W, e.nativeEvent.offsetX)))} onPointerLeave={() => setHover(null)}>
      {ticks(0, top, 4).map((v) => <g key={v}><line x1={L} x2={L + W} y1={py(v)} y2={py(v)} stroke="var(--grid)" /><text x={L - 6} y={py(v) + 4} textAnchor="end">{num(v)}</text></g>)}
      {ticks(lo, hi, Math.max(2, Math.floor(W / 110))).map((v) => <text key={v} x={px(v)} y={height - 5} textAnchor="middle">{num(v, 6)}</text>)}
      {([[b, "var(--buy)", L], [a, "var(--sell)", L + W]] as const).map(([l, c, e]) => <path key={c} d={area(l, e)} fill={c} fillOpacity={0.18} stroke={c} strokeWidth={2} />)}
      {hover !== null && <line data-hover x1={hover} x2={hover} y1={T} y2={T + H} stroke="var(--ink-2)" />}
    </svg> : <p className="empty">The book is empty at this moment. It is cleared at the end of each day.</p>}
      {at !== null && hover !== null && hit && (hit[0] || hit[1]) && <div className="tip" style={{ top: 6, ...(hover > w / 2 ? { right: w - hover + 10 } : { left: hover + 10 }) }}><b>{num(Math.round(at), 7)}</b>{hit[0] && <div><span><i style={{ background: "var(--buy)" }} />Bids at or above</span><span>{num(hit[0].q, 6)}</span></div>}{hit[1] && <div><span><i style={{ background: "var(--sell)" }} />Asks at or below</span><span>{num(hit[1].q, 6)}</span></div>}</div>}
    </div></Frame>;
}

/** Effects with 95% intervals, each standardised by its own SD so that outcomes in different units share one axis. */
export function Forest({ rows, title }: { rows: { label: string; group: string; color: string; est: number; lo: number; hi: number; natural: string }[]; title: string }) {
  const [ref, w] = useWidth(), [hover, setHover] = useState<number | null>(null), L = Math.min(250, w * 0.42), R = 14, W = w - L - R, h = 20, H = rows.length * h + 30;
  const [a, b] = pad(...range([0, ...rows.flatMap((r) => [r.lo, r.hi])])), px = (v: number) => L + ((v - a) / (b - a)) * W, groups = [...new Map(rows.map((r) => [r.group, r.color]))];
  if (!rows.length) return <p className="empty">No standardised effect can be drawn: the differences are identical in every replication. If they are all zero, the treatment never changed a trade in this design.</p>;
  return <Frame title={title} file="effects" legend={groups.map(([label, color]) => ({ label, color, square: true }))} data={() => ({ head: ["outcome", "arm", "estimate (SD)", "low", "high", "natural units"], rows: rows.map((r) => [r.label, r.group, r.est, r.lo, r.hi, r.natural]) })}>
    <div ref={ref} style={{ position: "relative" }}><svg className="plot" width={w} height={H} role="img" aria-label={title}>
      {ticks(a, b, Math.max(3, Math.floor(W / 80))).map((v) => <g key={v}><line x1={px(v)} x2={px(v)} y1={4} y2={H - 22} stroke={v === 0 ? "var(--ink-2)" : "var(--grid)"} /><text x={px(v)} y={H - 6} textAnchor="middle">{num(v, 3)}</text></g>)}
      {rows.map((r, i) => <g key={i} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}><rect x={0} y={4 + i * h} width={w} height={h} fill={hover === i ? "var(--sunk)" : "transparent"} data-hover />{(i === 0 || rows[i - 1].label !== r.label) && <text className="ink" x={L - 8} y={4 + i * h + 14} textAnchor="end">{r.label}</text>}
        <line x1={px(r.lo)} x2={px(r.hi)} y1={4 + (i + 0.5) * h} y2={4 + (i + 0.5) * h} stroke={r.color} strokeWidth={2} /><circle cx={px(r.est)} cy={4 + (i + 0.5) * h} r={4} fill={r.color} stroke="var(--panel)" strokeWidth={2} /></g>)}
    </svg>{hover !== null && rows[hover] && <div className="tip" style={{ top: 4 + (hover + 1) * h, ...(px(rows[hover].est) > w / 2 ? { right: w - px(rows[hover].est) + 12 } : { left: px(rows[hover].est) + 12 }) }}><b>{rows[hover].label}</b><div>{rows[hover].group}</div><div>{rows[hover].natural}</div></div>}</div></Frame>;
}

/** Histograms on a common axis, one panel per group. */
export function Distribution({ groups, title, file, unit }: { groups: { label: string; color: string; values: number[] }[]; title: string; file: string; unit: string }) {
  const [ref, w] = useWidth(), [hover, setHover] = useState<[number, number] | null>(null), all = groups.flatMap((g) => g.values), [lo0, hi0] = range(all), same = !(hi0 > lo0), lo = same ? lo0 - 1 : lo0, hi = same ? hi0 + 1 : hi0;
  const L = Math.min(150, w * 0.3), W = w - L - 14, bins = Math.max(8, Math.min(40, Math.ceil(Math.sqrt(all.length / Math.max(1, groups.length)) * 1.6))), h = 64, px = (v: number) => L + ((v - lo) / (hi - lo)) * W;
  const hist = groups.map((g) => { const c = new Array<number>(bins).fill(0); for (const v of g.values) c[Math.min(bins - 1, Math.floor(((v - lo) / (hi - lo)) * bins))]++; return c; }), top = Math.max(1, ...hist.flat()), bw = W / bins;
  const edge = (i: number) => lo + (i / bins) * (hi - lo), mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  return <Frame title={title} file={file} data={() => ({ head: ["group", "value"], rows: groups.flatMap((g) => g.values.map((v) => [g.label, v])) })}>
    <div ref={ref} style={{ position: "relative" }}><svg className="plot" width={w} height={groups.length * h + 22} role="img" aria-label={title}>
      {ticks(lo, hi, Math.max(2, Math.floor(W / 90))).map((v) => <g key={v}><line x1={px(v)} x2={px(v)} y1={0} y2={groups.length * h} stroke="var(--grid)" /><text x={px(v)} y={groups.length * h + 15} textAnchor="middle">{num(v, 4)}</text></g>)}
      {groups.map((g, k) => <g key={g.label}><text className="ink" x={L - 10} y={k * h + h - 24} textAnchor="end">{g.label}</text><text x={L - 10} y={k * h + h - 9} textAnchor="end">mean {num(mean(g.values), 4)}, n {g.values.length}</text>
        {hist[k].map((c, i) => c > 0 && <rect key={i} x={L + i * bw + 0.5} width={Math.max(1, bw - 1.5)} y={(k + 1) * h - 4 - (c / top) * (h - 14)} height={(c / top) * (h - 14)} rx={1.5} fill={g.color} opacity={hover && (hover[0] !== k || hover[1] !== i) ? 0.55 : 1} onPointerEnter={() => setHover([k, i])} onPointerLeave={() => setHover(null)} />)}
        <line x1={L} x2={L + W} y1={(k + 1) * h - 4} y2={(k + 1) * h - 4} stroke="var(--line-2)" /><line x1={px(mean(g.values))} x2={px(mean(g.values))} y1={k * h + 8} y2={(k + 1) * h - 4} stroke="var(--ink)" strokeWidth={1.5} /></g>)}
    </svg>{hover && <div className="tip" style={{ top: hover[0] * h, ...(edge(hover[1]) > (lo + hi) / 2 ? { right: w - px(edge(hover[1])) + 8 } : { left: px(edge(hover[1] + 1)) + 8 }) }}><b>{groups[hover[0]].label}</b><div>{num(edge(hover[1]))} to {num(edge(hover[1] + 1))} {unit}</div><div>{hist[hover[0]][hover[1]]} runs</div></div>}</div></Frame>;
}

export function Scatter({ groups, xLabel, yLabel, file, onPick }: { groups: { label: string; color: string; pts: { x: number; y: number; id: string }[] }[]; xLabel: string; yLabel: string; file: string; onPick?: (id: string) => void }) {
  const [ref, w] = useWidth(), [hover, setHover] = useState<{ x: number; y: number; id: string; g: string } | null>(null), H0 = 260, L = 62, B = 36, T = 8, W = w - L - 12, H = H0 - T - B, all = groups.flatMap((g) => g.pts);
  const [xa, xb] = pad(...range(all.map((p) => p.x))), [ya, yb] = pad(...range(all.map((p) => p.y))), px = (v: number) => L + ((v - xa) / (xb - xa)) * W, py = (v: number) => T + H - ((v - ya) / (yb - ya)) * H;
  return <Frame title={`${yLabel} against ${xLabel}`} file={file} legend={groups.map((g) => ({ label: g.label, color: g.color, square: true }))} data={() => ({ head: ["run", "arm", xLabel, yLabel], rows: groups.flatMap((g) => g.pts.map((p) => [p.id, g.label, p.x, p.y])) })}>
    <div ref={ref} style={{ position: "relative" }}><svg className="plot" width={w} height={H0} role="img" aria-label={`${yLabel} against ${xLabel}`}>
      {ticks(ya, yb, 5).map((v) => <g key={v}><line x1={L} x2={L + W} y1={py(v)} y2={py(v)} stroke="var(--grid)" /><text x={L - 6} y={py(v) + 4} textAnchor="end">{num(v, 4)}</text></g>)}{ticks(xa, xb, Math.max(2, Math.floor(W / 90))).map((v) => <text key={v} x={px(v)} y={T + H + 15} textAnchor="middle">{num(v, 4)}</text>)}<text x={L + W / 2} y={H0 - 4} textAnchor="middle">{xLabel}</text>
      {groups.map((g) => g.pts.map((p) => <circle key={p.id} cx={px(p.x)} cy={py(p.y)} r={hover?.id === p.id ? 6 : 4} fill={g.color} fillOpacity={0.65} stroke="var(--panel)" strokeWidth={1} style={onPick ? { cursor: "pointer" } : undefined} onPointerEnter={() => setHover({ ...p, g: g.label })} onPointerLeave={() => setHover(null)} onClick={() => onPick?.(p.id)} />))}
    </svg>{hover && <div className="tip" style={{ top: Math.max(0, py(hover.y) - 20), ...(px(hover.x) > w / 2 ? { right: w - px(hover.x) + 10 } : { left: px(hover.x) + 10 }) }}><b>{hover.id}</b><div>{hover.g}</div><div>{num(hover.x)} ; {num(hover.y)}</div></div>}</div></Frame>;
}

/** Diverging heatmap centred on zero. Values are printed, so colour is never the only channel. */
export function Heatmap({ rows, cols, z, title, file, note }: { rows: string[]; cols: string[]; z: (number | null)[][]; title: string; file: string; note: string }) {
  const m = Math.max(1e-9, ...z.flat().map((v) => Math.abs(v ?? 0)));
  const bg = (v: number | null) => (v === null ? "transparent" : `color-mix(in oklab, ${v > 0 ? "var(--s8)" : "var(--s1)"} ${Math.round((Math.abs(v) / m) * 62)}%, var(--mid))`);
  return <Frame title={title} file={file} data={() => ({ head: ["", ...cols], rows: rows.map((r, i) => [r, ...z[i]]) })}><div style={{ overflowX: "auto" }}><table className="tight" aria-label={title}><thead><tr><th />{cols.map((c) => <th key={c} className="n">{c}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={r}><td className="nowrap">{r}</td>{z[i].map((v, j) => <td key={j} className="n" style={{ background: bg(v), border: "1px solid var(--panel)", color: "var(--ink)" }}>{num(v, 2)}</td>)}</tr>)}</tbody></table></div><p className="muted small">{note}</p></Frame>;
}
/** Simple curve through [x, y] pairs in [0,1] (Lorenz curves). */
export function Lorenz({ curves }: { curves: { label: string; color: string; pts: [number, number][] }[] }) {
  const grid = Array.from({ length: 51 }, (_, i) => i / 50), at = (pts: [number, number][], x: number) => { const i = pts.findIndex((p) => p[0] >= x); if (i <= 0) return pts[0]?.[1] ?? 0; const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return x1 === x0 ? y1 : y0 + ((x - x0) / (x1 - x0)) * (y1 - y0); };
  return <LineChart title="Lorenz curve of agent wealth" file="lorenz" x={grid.map((g) => `${Math.round(g * 100)}%`)} zero height={190} fmt={(v) => `${Math.round(v * 100)}%`} series={[...curves.map((c) => ({ label: c.label, color: c.color, y: grid.map((g) => at(c.pts, g)) })), { label: "Equality", color: "var(--ink-2)", y: grid, width: 1 }]} />;
}
