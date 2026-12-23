"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAppState } from "../lib/client.ts";
import { Tag } from "./ui.tsx";

const NAV: ([string, string] | string)[] = [["/", "Research home"], ["/data", "Data explorer"], "Design", ["/market", "Market laboratory"], ["/agents", "Agent laboratory"], ["/experiments", "Experiment studio"], "Evidence", ["/validation", "Model validation"], ["/results", "Results workbench"], ["/export", "Research export"]];
export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname(), { data, error } = useAppState(), jobs = data?.jobs.filter((j) => j.state === "running" || j.state === "queued") ?? [];
  useEffect(() => { document.documentElement.dataset.theme = localStorage.getItem("theme") ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"); }, []);
  const theme = () => { const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = t; localStorage.setItem("theme", t); };
  return <div className="app"><a className="skip" href="#main">Skip to content</a>
    <nav className="rail" aria-label="Sections"><div className="brand"><b>PoliSim</b><span>Market microstructure research</span></div>
      {NAV.map((n) => (typeof n === "string" ? <div key={n} className="sep">{n}</div> : <Link key={n[0]} href={n[0]} aria-current={path === n[0] ? "page" : undefined}>{n[1]}</Link>))}
      <div className="foot"><button type="button" className="btn small" onClick={theme}>Light / dark</button></div></nav>
    <main className="work" id="main">{children}</main>
    <footer className="status">{data && <><span>Engine {data.engine}</span><span title={data.workspace}>Workspace {data.workspace}</span><span>{data.python.ok ? data.python.detail : <Tag tone="crit">Python unavailable: {data.python.detail}</Tag>}</span></>}{error && <span><Tag tone="crit">{error}</Tag></span>}<span className="grow" />
      <span>{jobs.length ? <Link href="/#jobs">{jobs[0].title}{jobs.length > 1 ? ` and ${jobs.length - 1} more` : ""} running</Link> : data ? "No jobs running" : "Loading"}</span></footer></div>;
}
