"""Where does clustering come from? Fitted variants, one mechanism switched off at a time; the same statistic for news, quotes, trades and activity.
Usage: mechanisms.py <calibration id> [paths]. Simulated data only (the fits used development data)."""
import json, sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from polisim_research import abm, paths
from polisim_research.calibrate import MOMENTS, moments

ABLATE = {  # what "off" means for each mechanism
    "B1 log stochastic volatility": {"fundamental.volatility": None}, "B2 GARCH": {"fundamental.volatility": None}, "B3 regime switching": {"fundamental.volatility": None},
    "C1 attention": {"attention": None}, "C2 strategy switching": {"switching": None}, "C3 order-flow persistence": {"flow": None}, "C4 liquidity withdrawal": {"maker": None}, "D stochastic volatility and attention": {"attention": None}, "A baseline": {"participation.momentum": 0},
}


def ac(x, lags):
    x = x[np.isfinite(x)]; x = x - x.mean(); s = (x * x).sum()
    return float(np.mean([(x[k:] * x[:-k]).sum() / s for k in lags])) if s > 0 else float("nan")


def measure(o: dict) -> dict:
    r = {k: np.diff(np.log(o[k][:, 0])) for k in ("fundamental", "mid", "close")}
    near, far = range(1, 6), range(6, 21)
    out = {}
    for k, x in r.items():
        out |= {f"{k}: sd": x.std(ddof=1), f"{k}: acf r(1)": ac(x, [1]), f"{k}: acf |r| 1-5": ac(np.abs(x), near), f"{k}: acf |r| 6-20": ac(np.abs(x), far)}
    v = o["volume"][:, 0].astype(float); v[v == 0] = np.nan; t = np.isfinite(v[1:])  # days without a trade are left out of the volume statistics
    out |= {"log volume: acf 1-5": ac(np.log(v), near), "|order imbalance|: acf 1-5": ac(np.abs(o["imbalance"][:, 0]), near), "days without a trade": float(np.isnan(v).mean()), "corr(|r|, log volume)": float(np.corrcoef(np.abs(r["close"][t]), np.log(v[1:][t]))[0, 1]), "share of return variance from news": float(np.corrcoef(r["close"], r["fundamental"])[0, 1] ** 2), "maker paused share": o["makers"]["makerPausedShare"], "maker result (bps of wealth)": o["metrics"].get("tradingReturnBps.marketMaker")}
    return out


if __name__ == "__main__":
    d = paths.HOME / "calibrations" / sys.argv[1]; R = int(sys.argv[2]) if len(sys.argv) > 2 else 16
    plan = paths.read_json(d / "result.json")["plan"]; n = 1088; jobs, tags = [], []
    for name in plan["models"]:
        f = paths.read_json(d / f"fit-{name}.json"); P = plan["models"][name]["parameters"]
        for tag, off in (("fitted", {}), ("mechanism off", ABLATE.get(name, {}))):
            for s in range(R):
                c = abm.configure(plan["base_config"], f["set"], P, f["theta"], n + 1, plan["burn_in_days"], 910000 + s, diagnostics=True)
                for k, v in off.items():
                    *h, last = k.split("."); t = c
                    for q in h:
                        t = t[q]
                    if v is None:
                        t.pop(last, None)
                    else:
                        t[last] = v
                jobs.append(c); tags.append((name, tag))
    runs, table = abm.run(jobs), {}
    for t, o in zip(tags, runs):
        table.setdefault(t, []).append(measure(o))
    rows = [{"model": m, "version": v, "paths": R, "statistics": {k: {"mean": float(np.nanmean(x)), "se": float(np.nanstd(x, ddof=1) / np.sqrt(R))} for k in q[0] if (x := np.array([np.nan if z[k] is None else z[k] for z in q], float)).size}} for (m, v), q in table.items()]
    paths.write_json(Path(__file__).resolve().parents[1] / "benchmarks/phase2/mechanisms.json", {"schema": "polisim.study/1", "study": "origin of volatility clustering", "data": "simulated", "calibration": sys.argv[1], "days": n, "rows": rows})
    for x in rows:
        s = x["statistics"]; print(f"{x['model'][:30]:30} {x['version']:14}" + " ".join(f"{s[k]['mean']:7.3f}" for k in ("fundamental: acf |r| 1-5", "mid: acf |r| 1-5", "close: acf |r| 1-5", "close: acf |r| 6-20", "close: acf r(1)", "fundamental: acf r(1)", "mid: acf r(1)", "log volume: acf 1-5", "|order imbalance|: acf 1-5", "corr(|r|, log volume)", "share of return variance from news", "maker paused share")))
