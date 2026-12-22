"""Can daily data show an effect of the settlement change of 29 August 2022? A placebo-date test of the before/after design.

For each outcome the change around the reform is compared with the same change around every other trading day. If ordinary days often
show changes as large, the design cannot separate the reform from normal market movement. Nothing here estimates a causal effect.
Input (local, not redistributed): index dataset id and a pickle/parquet with symbol, date, open, high, low, close, volume from 2017-08-24."""
import json, sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from polisim_research import data

EVENT, SIGNED = pd.Timestamp("2022-08-29"), pd.Timestamp("2022-06-29")
OTHER = {"HOSE odd lots": "2022-09-12", "Decree 65 on corporate bonds": "2022-09-16", "policy rate +1 point": "2022-09-23"}


def outcomes(p: pd.DataFrame) -> pd.DataFrame:
    p = p.sort_values(["symbol", "date"]).copy(); g = p.groupby("symbol")["close"]
    p["r"] = np.log(p["close"]) - np.log(g.shift())
    p = p[(p["volume"] > 0) & (p["low"] > 0) & p["r"].notna()]
    p["value"] = p["close"] * p["volume"]
    p["log value traded"] = np.log(p["value"]); p["absolute return"] = p["r"].abs(); p["high-low range"] = np.log(p["high"] / p["low"]); p["log illiquidity (Amihud)"] = np.log(p["r"].abs().clip(lower=1e-4) / p["value"])
    return p.groupby("date")[["log value traded", "absolute return", "high-low range", "log illiquidity (Amihud)"]].mean()


def change(y: np.ndarray, i: int, w: int, trend: bool) -> float:
    a, b = y[i - w : i], y[i : i + w]
    if not trend:
        return b.mean() - a.mean()
    t = np.arange(2 * w) - w; X = np.column_stack([np.ones(2 * w), t, t >= 0])  # interrupted time series: common slope, jump at the date
    return np.linalg.lstsq(X, np.concatenate([a, b]), rcond=None)[0][2]


def study(o: pd.DataFrame, unit: str) -> list[dict]:
    ix, rows = o.index, []
    k = ix.searchsorted(EVENT)
    for name in o:
        y = o[name].to_numpy()
        for w in (10, 20, 60):
            for trend in (False, True):
                p = np.array([change(y, i, w, trend) for i in range(w, len(y) - w) if abs(i - k) >= 2 * w]); e = change(y, k, w, trend)
                q = np.quantile(np.abs(p), 0.95)
                rows.append({"unit": unit, "outcome": name, "days_each_side": w, "design": "jump with trend" if trend else "before/after", "change_at_reform": float(e), "placebo_p": float((1 + np.sum(np.abs(p) >= abs(e))) / (len(p) + 1)), "smallest_change_distinguishable_5pct": float(q), "placebo_dates": len(p), "other_events_inside_window": [n for n, d in OTHER.items() if ix[k] <= pd.Timestamp(d) <= ix[min(k + w - 1, len(ix) - 1)]]})
    return rows


if __name__ == "__main__":
    _, i = data.load(sys.argv[1]); s = pd.read_pickle(sys.argv[2])
    rows = []
    for unit, d in (("VN-Index", i), (f"mean of {s['symbol'].nunique()} large stocks", s)):
        d = d.assign(date=pd.to_datetime(d["date"])); d = d[(d["date"] >= "2017-08-24")]
        rows += study(outcomes(d), unit)
    out = Path(__file__).resolve().parents[1] / "benchmarks/phase2/reform_2022.json"
    out.write_text(json.dumps({"schema": "polisim.study/1", "study": "feasibility of a before/after design for the 2022 settlement change", "data": "development data, daily, 2017-08-24 to 2026-12-22 (VNDIRECT, not redistributed)", "event": str(EVENT.date()), "public_since": str(SIGNED.date()), "tests": len(rows), "rows": rows}, indent=1) + "\n", encoding="utf8")
    t = pd.DataFrame(rows); print(t.drop(columns=["other_events_inside_window", "placebo_dates"]).round(3).to_string()); print("p<0.05:", (t["placebo_p"] < .05).sum(), "of", len(t), "Bonferroni:", (t["placebo_p"] < .05 / len(t)).sum())
