"""Do long simulated histories stay in one regime? Volatility by blocks of time and by price level; clustering inside blocks and across them.
Usage: stationarity.py <calibration id> [paths]. Simulated data only."""
import sys
from pathlib import Path

import numpy as np
from scipy.stats import spearmanr

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from polisim_research import abm, paths
from polisim_research.calibrate import moments


def ac(x):
    a = np.abs(x) - np.abs(x).mean(); return float(np.mean([(a[k:] * a[:-k]).sum() / (a * a).sum() for k in range(1, 6)])) if a.any() else np.nan


if __name__ == "__main__":
    d = paths.HOME / "calibrations" / sys.argv[1]; K = int(sys.argv[2]) if len(sys.argv) > 2 else 12; res = paths.read_json(d / "result.json"); plan, n, B = res["plan"], res["n"]["fit"], 250; rows = []
    for name in plan["models"]:
        f = paths.read_json(d / f"fit-{name}.json"); P = plan["models"][name]["parameters"]
        o = abm.run([abm.configure(plan["base_config"], f["set"], P, f["theta"], n + 1, plan["burn_in_days"], 930000 + k, diagnostics=True) for k in range(K)]); stat = []
        for x in o:
            c, v = x["close"][:, 0], x["fundamental"][:, 0]; r = np.diff(np.log(c)); m = len(r) // B; b = r[: m * B].reshape(m, B); lev = c[: m * B].reshape(m, B).mean(1)
            stat.append([ac(r), np.nanmean([ac(y) for y in b]), b.std(1).max() / max(b.std(1).min(), 1e-9), spearmanr(np.log(lev), b.std(1))[0], c.min(), c.max(), np.abs(np.log(c / v)).mean(), (r == 0).mean()])
        s = np.array(stat); keys = ["clustering whole path", "clustering inside blocks of 250 days", "highest / lowest block volatility", "rank correlation of price level and volatility", "lowest price", "highest price", "mean gap between price and value", "share of days without price change"]
        rows.append({"model": name, "days": n, "paths": K, **{k: {"mean": float(np.nanmean(s[:, i])), "min": float(np.nanmin(s[:, i])), "max": float(np.nanmax(s[:, i]))} for i, k in enumerate(keys)}}); print(name, n); [print(f"   {k:48} {np.nanmean(s[:, i]):10.3f}  [{np.nanmin(s[:, i]):.3f}, {np.nanmax(s[:, i]):.3f}]") for i, k in enumerate(keys)]
    out = Path(__file__).resolve().parents[1] / "benchmarks/phase2/stationarity.json"; old = paths.read_json(out) if out.exists() else {"schema": "polisim.study/1", "study": "stationarity of long simulated histories", "data": "simulated", "calibrations": {}}
    old["calibrations"][sys.argv[1]] = rows; paths.write_json(out, old)
