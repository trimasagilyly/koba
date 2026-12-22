"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { LineChart, Lorenz } from "../components/charts.tsx";
import { ConfigSource } from "../components/config.tsx";
import { Def, Head, Note, NumInput, Panel, ParamField, Split, Tag } from "../components/ui.tsx";
import { makerQuotes } from "../../core/agents.ts";
import { AGENT_TYPES, tickSizeAt, validateConfig, type AgentType, type SimConfig } from "../../core/config.ts";
import { AGENT_INFO, GROUP_PARAMS, RISK_PARAMS } from "../../core/paramDefs.ts";
import { Simulation } from "../../core/sim.ts";
import { gini, lorenz } from "../../core/stats.ts";
import { draft, getPath, num, setConfig, useStore } from "../lib/client.ts";

/** Exact endowment of the draft, produced by the engine itself. */
function endowment(cfg: SimConfig) {
  if (validateConfig(cfg).length) return null;
  const s = new Simulation(cfg), nav = Array.from(s.initialNav), total = nav.reduce((a, b) => a + b, 0);
  const groups = AGENT_TYPES.map((t, i) => { const v = nav.filter((_, a) => s.agentType[a] === i).sort((a, b) => a - b), sum = v.reduce((a, b) => a + b, 0); return { t, n: v.length, sum, share: sum / total, median: v[Math.floor(v.length / 2)] ?? null }; });
  return { total, groups, gini: gini(nav), lorenz: lorenz(nav) };
}
function Response({ t, cfg }: { t: AgentType; cfg: SimConfig }) {
  const s = cfg.strategies, sec = cfg.universe.securities[0];
  if (t === "marketMaker" || t === "volSensitiveMaker") {
    const p = s.marketMaker, tick = tickSizeAt(cfg.rules.tickSchedule, sec.initialPrice), mins = cfg.sessions.reduce((a, x) => a + (Number(x.end.slice(0, 2)) * 60 + Number(x.end.slice(3)) - Number(x.start.slice(0, 2)) * 60 - Number(x.start.slice(3))), 0);
    const sigma = (sec.dailyVol * Math.sqrt((1 - cfg.fundamental.overnightVarianceShare) / mins) * sec.initialPrice) / tick, inv = Array.from({ length: 41 }, (_, i) => (i - 20) / 2), q = inv.map((i) => { const x = makerQuotes(0, i, sigma, p.riskAversion, p.kappaPerTick, p.horizonMinutes), h = Math.max(p.minHalfSpreadTicks, x.halfSpread * p.spreadMultiplier); return { b: x.reservation - h, a: x.reservation + h, r: x.reservation }; });
    return <><LineChart title={`Quotes against inventory, ${sec.symbol} at normal volatility (ticks from the midpoint)`} file="maker-quotes" x={inv.map((i) => i.toFixed(1))} series={[{ label: "Ask", color: "var(--s2)", y: q.map((x) => x.a) }, { label: "Reservation price", color: "var(--s3)", y: q.map((x) => x.r), width: 1.5 }, { label: "Bid", color: "var(--s1)", y: q.map((x) => x.b) }]} unit="ticks" height={200} /><p className="muted small">Inventory is the deviation from the starting position, in units of one quote. Before rounding to ticks and before the rule that quotes never cross the market.</p></>;
  }
  if (t === "fundamentalist") {
    const p = s.fundamentalist, gap = Array.from({ length: 61 }, (_, i) => (i - 30) / 6), size = (th: number) => gap.map((g) => { const x = Math.abs(g) / 100; return x <= th ? 0 : Math.sign(g) * Math.min(3, x / th) * p.orderNavFraction * 100; });
    return <><LineChart title="Desired order against perceived mispricing (% of NAV; positive = buy)" file="fundamentalist-response" x={gap.map((g) => `${g.toFixed(1)}%`)} series={[{ label: "Least patient (0.5 x threshold)", color: "var(--s1)", y: size(p.thresholdMean * 0.5) }, { label: "Mean threshold", color: "var(--s2)", y: size(p.thresholdMean) }, { label: "Most patient (1.5 x)", color: "var(--s3)", y: size(p.thresholdMean * 1.5) }]} unit="%" height={200} /><p className="muted small">Mispricing is ln(perceived value / midpoint). The order is then limited by cash, holdings and the position limit.</p></>;
  }
  return <p className="muted">This strategy has no simple one-variable response curve. Its rule is described above; run the draft in the market laboratory to see its behaviour.</p>;
}
export default function Agents() {
  const cfg = useStore(draft).config, [t, setT] = useState<AgentType>("marketMaker"), e = useMemo(() => endowment(cfg), [cfg]), problems = useMemo(() => validateConfig(cfg), [cfg]), info = AGENT_INFO[t], maker = t === "volSensitiveMaker";
  return <><Head title="Agent laboratory" actions={<Link className="btn primary" href="/market">Run this population</Link>}>Who trades, how much wealth each group holds, how often it acts and by which rule. Composition, wealth and participation are separate settings, so an experiment can change one without the others.</Head>
    <Split id="agents" initial={310} left={<div className="stack"><ConfigSource /><Panel title="Wealth and risk limits"><div className="form" style={{ "--min": "125px" } as React.CSSProperties}>{RISK_PARAMS.map((d) => <ParamField key={d.path} d={d} value={getPath(cfg, d.path)} onChange={(v) => setConfig({ [d.path]: v })} />)}</div></Panel>
      <Panel title="Resulting endowment">{e ? <div className="stack"><dl className="facts"><dt>Agents</dt><dd>{e.groups.reduce((a, g) => a + g.n, 0)}</dd><dt>Total wealth</dt><dd>{num(e.total / 1e9, 7)} bn VND</dd><dt>Gini</dt><dd>{num(e.gini, 3)}</dd></dl><Lorenz curves={[{ label: "Wealth", color: "var(--s1)", pts: e.lorenz }]} /><p className="muted small">Computed by the engine for seed {cfg.seed}. Lot rounding stays as cash, so the total is exact.</p></div> : <Note tone="crit">{problems.slice(0, 4).join("; ")}</Note>}</Panel></div>}
      right={<div className="stack"><Panel title="Population" flush><table aria-label="Population" className="tight wraphead"><thead><tr><th>Strategy</th>{GROUP_PARAMS.map((g) => <th key={g.path}><Def text={g.definition}>{g.label}</Def> ({g.unit})</th>)}<th className="n">Actual wealth share</th><th className="n">Median wealth (m VND)</th></tr></thead><tbody>
        {AGENT_TYPES.map((x, i) => { const n = cfg.population[x]; return <tr key={x} aria-selected={x === t}><td><button type="button" className="btn small quiet" aria-pressed={x === t} onClick={() => setT(x)}>{AGENT_INFO[x].label}</button></td>{GROUP_PARAMS.map((g) => <td key={g.path} style={{ minWidth: 74 }}><NumInput label={`${AGENT_INFO[x].label}: ${g.label}`} scale={g.scale} value={getPath(cfg, `${g.path}.${x}`) as number} onCommit={(v) => setConfig({ [`${g.path}.${x}`]: v })} /></td>)}<td className="n">{n && e ? `${(100 * e.groups[i].share).toFixed(2)}%` : <span className="muted">none</span>}</td><td className="n">{n && e ? num(e.groups[i].median! / 1e6, 5) : ""}</td></tr>; })}</tbody></table></Panel>
        <Panel title={`Strategy: ${info.label}`} actions={cfg.population[t] ? null : <Tag tone="warn">No agents of this type in the draft</Tag>}><div className="stack"><p style={{ maxWidth: "95ch" }}>{info.summary}</p><div className="form">{[...info.params, ...(maker ? AGENT_INFO.marketMaker.params : [])].map((d) => <ParamField key={d.path} d={d} value={getPath(cfg, d.path)} onChange={(v) => setConfig({ [d.path]: v })} />)}</div>{maker && <p className="muted small">The quoting parameters are shared with ordinary market makers.</p>}<Response t={t} cfg={cfg} />
          <p className="muted small">Default values are plausible assumptions, not estimates. New strategy rules are written in core/agents.ts, where every strategy is one function.</p></div></Panel></div>} /></>;
}
