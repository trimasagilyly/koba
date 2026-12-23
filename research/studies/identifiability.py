"""Global sensitivity, profile objectives and equifinality from the design points of a finished comparison; parameter sets for the settlement study.
Usage: identifiability.py <calibration id> [models for parameter sets ...]. No new simulations."""
import sys
from pathlib import Path

import numpy as np
from scipy.stats import rankdata

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from polisim_research import abm, paths
from polisim_research.calibrate import MOMENTS

OUT = Path(__file__).resolve().parents[1] / "benchmarks/phase2"


def main_effect(x, y, bins=8):
    """Share of the variance of y explained by x alone (binned conditional means, corrected for the noise of bin means)."""
    g = np.minimum((rankdata(x, "ordinal") - 1) * bins // len(x), bins - 1).astype(int); n, k = len(y), bins
    within = sum(((y[g == b] - y[g == b].mean()) ** 2).sum() for b in range(k)); total = ((y - y.mean()) ** 2).sum()
    return float(max(0, 1 - (within / (n - k)) / (total / (n - 1))))


def analyse(plan, name, f):
    P, X, J, w = plan["models"][name]["parameters"], *(np.array(f["design"][k]) for k in ("X", "objective", "weight")); M, n0 = np.array(f["design"]["moments"]), plan["budget"]["design_points"]
    lo, hi = np.array([p["bounds"] for p in P], float).T; U = (X - lo) / (hi - lo); mu = w @ U; C = (U - mu).T @ ((U - mu) * w[:, None]); sd = np.sqrt(np.diag(C))
    names, near = [p["name"] for p in P], J < J.min() + 4
    prof = {}
    for j, p in enumerate(names):
        e = np.linspace(0, 1, 9); prof[p] = [{"from": float(lo[j] + e[b] * (hi - lo)[j]), "to": float(lo[j] + e[b + 1] * (hi - lo)[j]), "lowest_objective": float(J[q].min()) if (q := (U[:, j] >= e[b]) & (U[:, j] <= e[b + 1])).any() else None} for b in range(8)]
    return {"model": name, "design_points": len(X), "sensitivity_main_effects": {p: {m: main_effect(X[:n0, j], M[:n0, i]) for i, m in enumerate(MOMENTS)} for j, p in enumerate(names)}, "profile": prof, "posterior_correlation": {f"{names[a]} / {names[b]}": float(C[a, b] / sd[a] / sd[b]) for a in range(len(P)) for b in range(a) if sd[a] > 0 and sd[b] > 0},
            "equifinal": {"points_within_4_of_best": int(near.sum()), "spread_share_of_box": {p: float(np.ptp(U[near, j])) for j, p in enumerate(names)}}, "effective_posterior_points": f["effective_posterior_points"], "parameters": f["parameters"]}


if __name__ == "__main__":
    d = paths.HOME / "calibrations" / sys.argv[1]; plan = paths.read_json(d / "result.json")["plan"] if (d / "result.json").exists() else paths.read_json(paths.REPO / "research/plans/vnindex-v2.json")
    fits = {m: paths.read_json(d / f"fit-{m}.json") for m in plan["models"] if (d / f"fit-{m}.json").exists()}; res = {m: analyse(plan, m, f) for m, f in fits.items()}
    paths.write_json(OUT / "identifiability.json", {"schema": "polisim.study/1", "study": "identifiability", "calibration": sys.argv[1], "data": "development", "models": res})
    for m, r in res.items():
        print(f"== {m}: effective points {r['effective_posterior_points']:.1f}, {r['equifinal']['points_within_4_of_best']} within 4 of the best")
        for p, s in r["sensitivity_main_effects"].items():
            print(f"  {p[:38]:38}" + " ".join(f"{v:5.2f}" for v in s.values()), "| profile", " ".join("  -  " if b["lowest_objective"] is None else f"{b['lowest_objective']:5.0f}" for b in r["profile"][p]))
        print("  ", {k: round(v, 2) for k, v in r["posterior_correlation"].items()})
    sets, g = [], np.random.default_rng(20261228)  # markets drawn from the quasi-posteriors, for settlement_robustness2.mts
    for m in sys.argv[2:]:
        f, P, X, w = fits[m], plan["models"][m]["parameters"], np.array(fits[m]["design"]["X"]), np.array(fits[m]["design"]["weight"])
        for i in g.choice(len(X), 6, replace=False, p=w):
            c = abm.configure(plan["base_config"], f["set"], P, X[i], 10, 10, 1); [c.pop(k, None) for k in ("schema", "name", "seed", "calendar", "warmup")]
            sets.append({"label": f"{m}, " + ", ".join(f"{p['name']} {v:.3g}" for p, v in zip(P, X[i])), "set": c})
    if sets:
        paths.write_json(OUT / "parameter_sets.json", {"schema": "polisim.study/1", "study": "markets drawn from quasi-posteriors", "calibration": sys.argv[1], "sets": sets})
