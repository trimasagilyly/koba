"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Action, Head, Note, Panel, StateTag, Table, Tag, dataTone } from "./components/ui.tsx";
import { api, draft, duration, num, refresh, submitJob, useApi, useAppState, useStore, when } from "./lib/client.ts";
import type { Job, Project } from "./lib/types.ts";

function JobLog({ id, state }: { id: string; state: string }) {
  const [v, setV] = useState(0), { data } = useApi<{ log: string }>(`/api/jobs/${id}`, `${state}${v}`);
  return <div className="stack" style={{ padding: "8px 12px" }}><pre tabIndex={0}>{data ? data.log || "No output yet." : "Loading"}</pre><div><button type="button" className="btn small" onClick={() => setV(v + 1)}>Refresh output</button></div></div>;
}
export default function Home() {
  const { data: s } = useAppState(), router = useRouter(), d = useStore(draft), [open, setOpen] = useState<string | null>(null), [name, setName] = useState<string | null>(null), nm = name ?? d.project ?? "";
  const cal = s?.calibrations ?? [], errors = s?.datasets.filter((x) => x.quality.errors).length ?? 0;
  const load = async (n: string) => { const p = await api<Project>(`/api/projects?name=${encodeURIComponent(n)}`); draft.set({ project: p.name, note: p.note, config: p.config, spec: p.spec }); router.push("/experiments"); };
  return <><Head title="Research home" actions={<Link className="btn primary" href="/experiments">Design an experiment</Link>}>Everything below is read from the workspace on this computer. Results describe a simulated market under stated assumptions; they are not evidence about a real one unless a calibration has passed its own tests.</Head>
    <div className="stack">
      <Panel title="Experiments" flush height={340} actions={<Link href="/results">Open the results workbench</Link>}>
        {!s ? <p className="empty">Loading</p> : !s.experiments.length ? <div className="empty">No experiments yet. The settlement benchmark compares T+2, T+1 and T+0 with everything else held fixed.<div className="row"><Action primary run={async () => submitJob({ kind: "run", spec: (await import("../experiments/benchmark-study.ts")).BENCHMARKS["settlement-only"] })}>Run the settlement benchmark (600 runs)</Action></div></div>
          : <Table label="Experiments" rows={s.experiments} rowKey={(e) => e.id} onPick={(e) => router.push(`/results?id=${e.id}`)} cols={[
            { key: "t", head: "Title", cell: (e) => <><b>{e.manifest.title}</b><div className="muted mono">{e.id}</div></>, sort: (e) => e.manifest.title }, { key: "s", head: "State", cell: (e) => <StateTag s={e.status?.state} />, sort: (e) => e.status?.state ?? "" },
            { key: "r", head: "Runs", n: true, cell: (e) => `${e.status?.completed ?? 0} / ${e.manifest.design.total_runs}`, sort: (e) => e.manifest.design.total_runs }, { key: "k", head: "Kind", cell: (e) => e.manifest.kind }, { key: "m", head: "Market data", cell: (e) => <Tag tone={dataTone(e.manifest.universe_status)}>{e.manifest.universe_status}</Tag> },
            { key: "a", head: "Analysis", cell: (e) => (e.hasAnalysis ? "available" : <span className="muted">not run</span>) }, { key: "d", head: "Created", cell: (e) => <span className="nowrap">{when(e.manifest.created_at)}</span>, sort: (e) => e.manifest.created_at }]} />}
      </Panel>
      <div className="cols">
        <Panel title="Validation status" actions={<Link href="/validation">Details</Link>}>
          <div className="stack">
            {s?.validity && <Note tone={s.validity.tone}><b>{s.validity.verdict}.</b> {s.validity.scope}</Note>}
            {!cal.length && !s?.validity && <Note tone="warn">No calibration has been run in this workspace. Model parameters are assumptions.</Note>}
            {cal.slice(0, 3).map((c) => <Note key={c.id} tone={c.verdict.status.startsWith("validated") ? "good" : "crit"}><b>{c.plan.symbol}: {c.verdict.status}.</b> {c.verdict.failed_moments_test.length} of {Object.keys(c.moments).length} moments fail on the test window; ranked {c.ranking.test.indexOf("ABM (calibrated)") + 1} of {c.ranking.test.length} models. {c.verdict.scope}</Note>)}
            <p className="muted">A calibration to an index says nothing about spreads, depth, single stocks or a settlement change.</p>
          </div></Panel>
        <Panel title="Datasets" actions={<Link href="/data">Open the data explorer</Link>} flush>
          {s?.datasets.length ? <><Table label="Datasets" rows={s.datasets} rowKey={(x) => x.dataset_id} onPick={(x) => router.push(`/data?id=${x.dataset_id}`)} cols={[{ key: "n", head: "Name", cell: (x) => x.name }, { key: "r", head: "Rows", n: true, cell: (x) => num(x.rows, 7) }, { key: "q", head: "Checks", cell: (x) => (x.quality.errors ? <Tag tone="crit">{x.quality.errors} failed</Tag> : x.quality.warnings ? <Tag tone="warn">{x.quality.warnings} warnings</Tag> : <Tag tone="good">none failed</Tag>) }, { key: "v", head: "Verification", cell: (x) => <Tag tone={dataTone(x.verification.status)}>{x.verification.status}</Tag> }]} />{errors > 0 && <p className="small muted" style={{ padding: "6px 12px" }}>Datasets with failed checks cannot feed a simulation or be attested.</p>}</> : <p className="empty">No datasets imported.</p>}</Panel>
        <Panel title="Saved projects" actions={null}>
          <div className="stack"><form className="row" onSubmit={(e) => e.preventDefault()}><input aria-label="Project name" placeholder="Project name" style={{ width: 200 }} value={nm} onChange={(e) => setName(e.target.value)} /><Action disabled={!nm.trim()} run={async () => { await api("/api/projects", { body: { ...d, name: nm } }); draft.set({ ...d, project: nm.trim() }); setName(null); await refresh(); }}>Save working draft</Action></form>
            {s?.projects.length ? <Table label="Projects" tight rows={s.projects} rowKey={(p) => p.name} cols={[{ key: "n", head: "Name", cell: (p) => <b>{p.name}</b> }, { key: "d", head: "Saved", cell: (p) => when(p.savedAt) }, { key: "a", head: "", cell: (p) => <span className="row"><Action small run={() => load(p.name)}>Open</Action><Action small run={async () => { if (confirm(`Delete project "${p.name}"? Experiments already run are kept.`)) { await api(`/api/projects?name=${encodeURIComponent(p.name)}`, { method: "DELETE" }); await refresh(); } }}>Delete</Action></span> }]} /> : <p className="muted">A project stores the current market configuration and experiment design. Opening one replaces the working draft.</p>}</div></Panel>
      </div>
      <Panel title="Jobs" flush id="jobs">{s?.jobs.length ? <Table<Job> label="Jobs" rows={s.jobs.slice(0, 15)} rowKey={(j) => j.id} cols={[
        { key: "t", head: "Job", cell: (j) => <button type="button" className="btn small quiet" aria-expanded={open === j.id} onClick={() => setOpen(open === j.id ? null : j.id)}>{j.title}</button> }, { key: "s", head: "State", cell: (j) => <StateTag s={j.state} /> },
        { key: "p", head: "Progress", cell: (j) => { const e = j.kind === "run" ? s.experiments.find((x) => x.id === j.target)?.status : null; return e ? <span className="row"><progress max={e.total} value={e.completed + e.failed} aria-label="Runs finished" /> {e.completed} / {e.total}</span> : <span className="muted">–</span>; } },
        { key: "d", head: "Started", cell: (j) => when(j.createdAt) }, { key: "l", head: "Duration", n: true, cell: (j) => (j.endedAt && j.startedAt ? duration(Date.parse(j.endedAt) - Date.parse(j.startedAt)) : "–") }, { key: "c", head: "", cell: (j) => (j.state === "running" ? <Action small run={async () => { await api(`/api/jobs/${j.id}`, { method: "DELETE" }); await refresh(); }}>Cancel</Action> : null) }]} /> : <p className="empty">No jobs yet.</p>}
        {open && s && <JobLog id={open} state={s.jobs.find((j) => j.id === open)?.state ?? ""} />}</Panel>
    </div></>;
}
