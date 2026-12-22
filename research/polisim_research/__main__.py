import argparse, json, sys


def kv(items, cast=str):
    out = {}
    for x in items or []:
        k, s, v = x.partition("=")
        if not s:
            raise SystemExit(f'error: expected name=value, got "{x}"')
        out[k] = cast(v)
    return out


def main():
    from . import paths

    ap = argparse.ArgumentParser(prog="polisim_research")
    sub = ap.add_subparsers(dest="cmd", required=True)
    for c in ("analyze", "export"):
        sub.add_parser(c).add_argument("id")
    sub.add_parser("calibrate").add_argument("plan")
    q = sub.add_parser("calibrate2", help="calibration protocol version 2, development data"); q.add_argument("plan"); q.add_argument("--only", action="append", metavar="MODEL")
    sub.add_parser("freeze", help="fix an evaluation protocol before opening a sealed window").add_argument("protocol")
    sub.add_parser("evaluate", help="open a sealed window once, for a frozen protocol").add_argument("protocol")
    sub.add_parser("backup").add_argument("target", nargs="?")
    q = sub.add_parser("restore"); q.add_argument("source"); q.add_argument("--to")
    q = sub.add_parser("registry", help="which windows have been used"); q.add_argument("--check", nargs=3, metavar=("FAMILY", "START", "END"))
    d = sub.add_parser("data").add_subparsers(dest="data", required=True)
    i = d.add_parser("import", help="import a CSV or Parquet file")
    i.add_argument("path"); i.add_argument("--name", required=True); i.add_argument("--kind", required=True)
    i.add_argument("--source", required=True); i.add_argument("--license", required=True); i.add_argument("--currency", required=True)
    i.add_argument("--price-unit", type=float, default=1.0); i.add_argument("--market-cap-unit", type=float, default=1.0)
    i.add_argument("--adjustment", default="unknown"); i.add_argument("--effective-date"); i.add_argument("--notes", default=""); i.add_argument("--band-pct", type=float)
    i.add_argument("--map", action="append", metavar="field=column"); i.add_argument("--set", action="append", metavar="field=constant")
    p = d.add_parser("provider", help="fetch from a built-in provider"); p.add_argument("id"); p.add_argument("--symbol"); p.add_argument("--to", metavar="YYYY-MM-DD", help="last date to request"); p.add_argument("--from", dest="start", metavar="YYYY-MM-DD", help="first date to keep (cafef-index, yahoo-index)")
    d.add_parser("list")
    q = d.add_parser("quality"); q.add_argument("id")
    q = d.add_parser("preview"); q.add_argument("id"); q.add_argument("--symbol")
    q = d.add_parser("query", help="DuckDB SQL over the view `data`"); q.add_argument("id"); q.add_argument("sql")
    q = d.add_parser("diagnose", help="econometric report for one daily series"); q.add_argument("id"); q.add_argument("--symbol")
    q = d.add_parser("attest"); q.add_argument("id"); q.add_argument("--by", required=True); q.add_argument("--evidence", required=True)
    q = d.add_parser("universe", help="build a simulation universe block"); q.add_argument("id"); q.add_argument("--shares", action="append", required=True, metavar="SYMBOL=count")
    a = ap.parse_args()
    show = lambda o: print(json.dumps(paths._clean(o), indent=1, ensure_ascii=False, default=str))
    if a.cmd == "analyze":
        from .analyze import analyze, g, pfmt

        r = analyze(a.id)
        for e in r["effects"]:
            if e["cell"] == "all":
                print(f"{e['role']:9} {e['label'][:38]:38} {e['treatment'][:20]:20} diff {g(e['effect']):>9} [{g(e['ci_low'])}, {g(e['ci_high'])}]  dz {g(e['effect_size'], 2):>6}  p_adj {pfmt(e['p_adjusted'])}  n {e['n']}")
        print(r["note"])
    elif a.cmd == "export":
        from .export import export

        print(export(a.id))
    elif a.cmd == "calibrate2":
        from .calibrate2 import run_plan

        print(run_plan(a.plan, a.only, lambda x: print(x, flush=True))["id"])
    elif a.cmd == "backup":
        from .backup import backup

        show(backup(a.target))
    elif a.cmd == "restore":
        from .backup import restore

        show(restore(a.source, a.to))
    elif a.cmd == "freeze":
        from .registry import freeze

        show(freeze(a.protocol))
    elif a.cmd == "evaluate":
        from .calibrate2 import evaluate

        r = evaluate(a.protocol); show({"opened": r["opened"], "verdict": r["verdict"], "p": {m: {"joint": t["joint_p"], "predictive": t["predictive"]["p"], "data_covariance": t["data_covariance"]["p"]} for m, t in r["tests"].items()}})
    elif a.cmd == "registry":
        from . import registry

        if a.check:
            show(registry.status(*a.check))
        else:
            for e in registry.ledger():
                print(f"{e['seq']:3} {e['at'][:16]} {e['event']:11} {e['family']:9} {e['start']} .. {e['end']}  {e['purpose']}")
    elif a.cmd == "calibrate":
        from .calibrate import calibrate

        r = calibrate(a.plan)
        print(r["id"], "-", r["verdict"]["status"])
        for m in r["ranking"]["test"]:
            print(f"{m:34}" + "".join(f"  {k} {r['models'][m][k]['distance']:9.1f}" for k in ("train", "validation", "test")))
        print("critical value", round(r["critical_value_95"], 1), "| failed on test:", ", ".join(r["verdict"]["failed_moments_test"]) or "none")
    else:
        from . import data

        if a.data == "import":
            if a.kind not in data.SCHEMAS:
                raise SystemExit(f"error: --kind must be one of {', '.join(data.SCHEMAS)}")
            prov = data.Provenance(a.source, a.license, a.currency, a.price_unit, a.market_cap_unit, a.adjustment, a.effective_date, a.notes)
            show(data.ingest(data.PROVIDERS["file"].fetch(path=a.path, name=a.name, kind=a.kind, provenance=prov, columns=kv(a.map), constants=kv(a.set)), a.band_pct))
        elif a.data == "provider":
            if a.id not in data.PROVIDERS or a.id == "file":
                raise SystemExit("error: available providers: " + ", ".join(k for k in data.PROVIDERS if k != "file"))
            show(data.ingest(data.PROVIDERS[a.id].fetch(**{k: v for k, v in (("symbol", a.symbol), ("to", a.to), ("start", a.start)) if v})))
        elif a.data == "list":
            for m in data.datasets():
                print(f"{m['dataset_id']}  {m['kind']}  {m['rows']} rows  {m['quality']['errors']} errors, {m['quality']['warnings']} warnings  {m['verification']['status']}")
        elif a.data == "quality":
            data.load(a.id); show(paths.read_json(paths.DATASETS / a.id / "quality.json"))
        elif a.data == "preview":
            show(data.preview(a.id, a.symbol))
        elif a.data == "query":
            print(data.query(a.id, a.sql).to_string(index=False))
        elif a.data == "diagnose":
            import numpy as np
            from .econometrics import report

            m, df = data.load(a.id)
            if m["kind"] not in ("ohlcv", "index"):
                raise SystemExit("error: diagnostics need a dated price series")
            g = df[df["symbol"] == (a.symbol or df["symbol"].iloc[0])].dropna(subset=["close"]).sort_values("date")
            show(report(np.log(g["close"]).diff().dropna().to_numpy()))
        elif a.data == "attest":
            show(data.attest(a.id, a.by, a.evidence)["verification"])
        elif a.data == "universe":
            s = kv(a.shares, float)
            show(data.universe(a.id, list(s), s))


try:
    main()
except ModuleNotFoundError as e:
    print(f"error: Python package {e.name!r} is not installed. Run: node cli/app.ts setup", file=sys.stderr)
    sys.exit(1)
except (ValueError, OSError) as e:
    print(f"error: {e}", file=sys.stderr)
    sys.exit(1)
