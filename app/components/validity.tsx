"use client";
import { useState } from "react";
import { Def, Note, Panel, Seg, Table, Tag } from "./ui.tsx";
import { num, when } from "../lib/client.ts";
import type { Calibration2, Validity } from "../lib/types.ts";

const MOMENT: Record<string, string> = { sd: "Daily volatility", excess_kurtosis_log: "Fat tails (log excess kurtosis)", hill_inverse: "Inverse tail index", acf1: "Autocorrelation, lag 1", acf_abs_1_5: "Volatility clustering, lags 1-5", acf_abs_6_20: "Volatility clustering, lags 6-20" };
const List = ({ title, items }: { title: string; items: string[] }) => <div><h3>{title}</h3><ul>{items.map((x) => <li key={x}>{x}</li>)}</ul></div>;
/** What the model may and may not be used for, with the evidence. */
export function ValidityPanel({ v }: { v: Validity }) {
  return <Panel title="Model status and research validity" actions={<Tag tone={v.tone}>{v.verdict}</Tag>}><div className="stack">
    <dl className="facts"><dt>Model</dt><dd>{v.selected_model}, engine {v.model_version}</dd><dt>Scope of the tests</dt><dd>{v.scope}</dd></dl>
    <div className="cols"><List title="You may say" items={v.permitted} /><List title="Not supported" items={v.unsupported} /></div>
    <div className="cols"><List title="Failed tests" items={v.failed} /><div><h3>Evidence</h3><ul>{v.evidence.map((e) => <li key={e.file}>{e.text} <span className="mono small muted">{e.file}</span></li>)}</ul></div></div>
    <div><h3><Def text="A window counts as spent once a model has been judged on it. Renaming the dataset or moving the dates does not make it independent again: overlaps are checked by market and by content.">Data windows</Def></h3>
      <Table label="Data windows" rows={v.windows} rowKey={(w) => `${w.family}${w.start}${w.end}${w.state}`} cols={[{ key: "f", head: "Series", cell: (w) => w.family }, { key: "d", head: "Dates", cell: (w) => <span className="nowrap">{w.start} to {w.end}</span> }, { key: "s", head: "State", cell: (w) => <Tag tone={w.state === "sealed" ? "good" : w.state === "spent" ? "crit" : "none"}>{w.state === "sealed" ? "sealed, still independent" : w.state}</Tag> }, { key: "p", head: "Use", cell: (w) => w.purpose }]} /></div>
    <List title="Data" items={v.data} />
  </div></Panel>;
}

/** Calibration protocol 2: model variants side by side on development data. */
export function Comparison({ c }: { c: Calibration2 }) {
  const wins = Object.keys(c.tests), [win, setWin] = useState(wins[0]), names = Object.keys(c.tests[win]), [pick, setPick] = useState(Object.keys(c.fits)[0]), t = c.tests[win][pick], fit = c.fits[pick];
  return <div className="stack"><Panel title={`${c.plan.symbol}: model variants`} actions={<Tag tone="warn">development data only</Tag>}><div className="stack"><Note tone="warn">{c.plan.role} These results choose between variants. They are not a validation.</Note><p className="muted small">{c.dataset.source}. Fitted on {c.plan.fit_window.join(" to ")}. {when(c.created_at)}</p></div></Panel>
    <Panel title="Comparison" flush><Table label="Variants" rows={names} rowKey={(k) => k} picked={pick} onPick={setPick} cols={[{ key: "m", head: "Model", cell: (k) => <>{c.fits[k] ? <b>{k}</b> : k}<div className="muted small">{c.fits[k]?.description ?? "Statistical baseline"}</div></> }, ...wins.map((w) => ({ key: w, head: <Def text="Chance of a result at least this far from the model if the model were true, from two joint tests of six moments with a correction for doing two. Below 0.05: rejected.">{w}</Def>, n: true, cell: (k: string) => <span className="nowrap"><Tag tone={c.tests[w][k].joint_p < 0.05 ? "crit" : "none"}>p {num(c.tests[w][k].joint_p, 2)}</Tag></span>, sort: (k: string) => c.tests[w][k].joint_p })), { key: "r", head: "Simulations used", n: true, cell: (k) => c.fits[k]?.runs ?? "-" }]} /></Panel>
    <Panel title={`Moments: ${pick}`} actions={<Seg label="Window" value={win} options={wins.map((w) => [w, w] as const)} onChange={setWin} />} flush><Table label="Moments" rows={Object.keys(t.observed)} rowKey={(k) => k} cols={[{ key: "k", head: "Moment", cell: (k) => MOMENT[k] ?? k }, { key: "o", head: "Observed", n: true, cell: (k) => num(t.observed[k], 3) }, { key: "s", head: "Simulated", n: true, cell: (k) => num(t.simulated_mean[k], 3) }, { key: "i", head: "90% of simulated paths", n: true, cell: (k) => t.simulated_90[k].map((x) => num(x, 3)).join(" to ") }, { key: "p", head: "", cell: (k) => (t.predictive.p_single[k] < 0.05 ? <Tag tone="crit">outside</Tag> : <Tag tone="none">inside</Tag>) }]} /></Panel>
    {fit && <Panel title={`Parameters: ${pick}`} actions={<Def text="In a recovery test with known parameters these intervals held the true value in 64% of cases, not 90%. Read them as a lower limit of the uncertainty.">Intervals are too narrow</Def>} flush><Table label="Parameters" rows={fit.parameters} rowKey={(p) => p.parameter} cols={[{ key: "p", head: "Parameter", cell: (p) => p.parameter }, { key: "e", head: "Estimate", n: true, cell: (p) => num(p.estimate, 3) }, { key: "i", head: "90% interval", n: true, cell: (p) => p.interval_90.map((x) => num(x, 3)).join(" to ") }, { key: "b", head: "Searched", n: true, cell: (p) => p.bounds.join(" to ") }, { key: "s", head: "", cell: (p) => (fit.effective_posterior_points < 5 ? <Tag tone="warn">uncertainty not resolved</Tag> : p.identified ? <Tag tone="none">constrained by the data</Tag> : <Tag tone="warn">{p.at_bound ? "at a search limit" : "not identified"}</Tag>) }]} /></Panel>}</div>;
}
