"""Does modelling several shares instead of one synthetic index security improve the index properties? Development data only (2017-08-24 on).
Usage: multi_asset.py <calibration id> <index dataset> <stocks.pkl, local> [paths]. Forward comparison: nothing is re-fitted, inputs per share come from the shares' own moments."""
import json, sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from polisim_research import abm, data, paths
from polisim_research.calibrate import MOMENTS, moments

EX = ["mean pairwise correlation", "first factor share", "sd of share / sd of index", "share acf |r| 1-5", "share log excess kurtosis", "corr(|market|, dispersion across shares)"]


def panel(R: np.ndarray) -> np.ndarray:
    """R: days x shares. Six moments of the equal-weight index, then cross-section statistics."""
    ix, C, n = R.mean(1), np.corrcoef(R.T), R.shape[1]; m = np.array([moments(R[:, j]) for j in range(n)])
    return np.concatenate([moments(ix), [(C.sum() - n) / (n * n - n), np.linalg.eigvalsh(C)[-1] / n, np.median(R.std(0)) / ix.std(), np.median(m[:, 4]), np.median(m[:, 1]), np.corrcoef(np.abs(ix), R.std(1))[0, 1]]])


if __name__ == "__main__":
    d = paths.HOME / "calibrations" / sys.argv[1]; K = int(sys.argv[4]) if len(sys.argv) > 4 else 24; name = "B1 log stochastic volatility"
    plan = paths.read_json(d / "result.json")["plan"]; f = paths.read_json(d / f"fit-{name}.json"); P = plan["models"][name]["parameters"]; a, b = plan["fit_window"]
    s = pd.read_pickle(sys.argv[3]); c = s.pivot(index="date", columns="symbol", values="close").sort_index(); R = np.log(c).diff()[a:b].iloc[1:]
    R = R.loc[:, R.notna().mean() > 0.99].fillna(0); top = s[(s["date"] >= a) & (s["date"] <= b) & s["symbol"].isin(R.columns)].assign(v=lambda x: x["close"] * x["volume"]).groupby("symbol")["v"].mean().nlargest(10).index
    R10 = R[list(top)].to_numpy(); obs, n = panel(R10), len(R10); corr = obs[6]
    one = [abm.configure(plan["base_config"], f["set"], P, f["theta"], n + 1, plan["burn_in_days"], 500000 + k) for k in range(K)]
    ten = []
    for k in range(K):
        t = abm.configure(plan["base_config"], f["set"], P, f["theta"], n + 1, plan["burn_in_days"], 500000 + k)
        scale = f["theta"][0] / R.to_numpy().mean(1).std()  # the index fit turns a target return volatility into a news volatility; the same ratio is used per share
        t["universe"]["securities"] = [{"symbol": f"S{j}", "initialPrice": 50000, "sharesOutstanding": 100_000_000, "dailyVol": float(R10[:, j].std() * scale), "marketCorr": float(np.sqrt(corr))} for j in range(10)]
        t["risk"]["watchlistSize"] = 10; ten.append(t)
    A = np.array([moments(np.diff(np.log(o["close"][:, 0]))) for o in abm.run(one)]); T = np.array([panel(np.diff(np.log(o["close"]), axis=0)) for o in abm.run(ten)])
    rows = []
    for i, k in enumerate(MOMENTS + EX):
        q = lambda M: None if i >= M.shape[1] else {"mean": float(M[:, i].mean()), "range_90": np.quantile(M[:, i], [0.05, 0.95]).tolist()}
        rows.append({"statistic": k, "ten_shares_observed": float(obs[i]), "one_security_model": q(A), "ten_share_model": q(T)})
        g = lambda x: "-" if x is None else f"{x['mean']:.3f} [{x['range_90'][0]:.3f}, {x['range_90'][1]:.3f}]"
        print(f"{k:45} observed {obs[i]:7.3f}   one security {g(q(A)):28} ten shares {g(q(T))}")
    paths.write_json(Path(__file__).resolve().parents[1] / "benchmarks/phase2/multi_asset.json", {"schema": "polisim.study/1", "study": "one synthetic index security against ten shares", "data": "development; ten most traded of the shares with complete history, chosen with today's knowledge (survivorship bias)", "window": [a, b], "paths": K, "refitted": False, "index": "equal weight, fixed; no capitalisation weights, corporate actions or sector structure", "rows": rows})
