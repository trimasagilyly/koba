"""Simulated method of moments with temporal train/validation/test separation, identifiability checks and baselines.

Protocol, fixed before any fit:
  1. Split the empirical series by date into train, validation and test.
  2. Fit every model on TRAIN only. Moment weights come from a block bootstrap of TRAIN.
  3. Score all models on VALIDATION; this is where model choice is allowed.
  4. Score on TEST once. The result file records how often this test window has been used.
"""
from __future__ import annotations

import datetime as dt, hashlib, json, subprocess, tempfile

import numpy as np
import pandas as pd
from scipy import stats
from scipy.optimize import minimize
from scipy.stats import qmc

from . import data, econometrics, figures, paths

MOMENTS = ["sd", "excess_kurtosis_log", "hill_inverse", "acf1", "acf_abs_1_5", "acf_abs_6_20"]
MOMENT_INFO = {
    "sd": "Standard deviation of daily log returns", "excess_kurtosis_log": "sign(k) log(1+|k|), k = excess kurtosis (log tames its sampling variance)", "hill_inverse": "1 / Hill tail index (largest 5% of |r|); higher = heavier tails",
    "acf1": "Lag-1 autocorrelation of returns", "acf_abs_1_5": "Mean autocorrelation of |r|, lags 1-5 (volatility clustering)", "acf_abs_6_20": "Mean autocorrelation of |r|, lags 6-20 (persistence of clustering)",
}


def moments(r: np.ndarray) -> np.ndarray:
    r = np.asarray(r, float)
    if len(r) < 100 or r.std() == 0:
        return np.full(len(MOMENTS), np.nan)
    a = np.abs(r) - np.abs(r).mean()
    ac = [float((a[k:] * a[:-k]).sum() / (a * a).sum()) for k in range(1, 21)]
    c = r - r.mean()
    k = stats.kurtosis(r)
    return np.array([r.std(ddof=1), np.sign(k) * np.log1p(abs(k)), 1 / econometrics.hill(r), float((c[1:] * c[:-1]).sum() / (c * c).sum()), np.mean(ac[:5]), np.mean(ac[5:])])


def block_bootstrap(r, n, reps, rng, block=40):
    """Moving-block bootstrap paths of length n."""
    r = np.asarray(r)
    for _ in range(reps):
        s = rng.integers(0, len(r) - block + 1, n // block + 1)
        yield np.concatenate([r[i : i + block] for i in s])[:n]


def score(m, target, se):
    z = (m - target) / se
    return float(z @ z), z


# ------------------------------------------------------------------ baselines: fit(train) -> simulate(n, rng)
def fit_gaussian(r):
    mu, sd = r.mean(), r.std(ddof=1)
    return {"mu": mu, "sigma": sd}, lambda n, g: g.normal(mu, sd, n)


def fit_random_walk(r):
    sd = np.sqrt(np.mean(r**2))
    return {"sigma": sd}, lambda n, g: g.normal(0, sd, n)


def fit_resample(r):
    return {"observations": len(r)}, lambda n, g: g.choice(r, n)


def fit_sv(r):
    """Log-normal stochastic volatility, AR(1) log-variance, fitted by its closed-form moments of log r^2."""
    y = np.log((r - r.mean()) ** 2 + 1e-12)
    y = np.clip(y, np.quantile(y, 0.005), None)
    v = max(1e-3, y.var() - np.pi**2 / 2)
    ac = [np.mean((y[k:] - y.mean()) * (y[:-k] - y.mean())) for k in range(1, 31)]
    pos = np.array([(k + 1, a) for k, a in enumerate(ac) if a > 0.02 * v])
    phi = float(np.clip(np.exp(np.polyfit(pos[:, 0], np.log(pos[:, 1]), 1)[0]), 0, 0.995)) if len(pos) > 3 else 0.9
    s2 = max(1e-3, min(v, pos[:5, 1].mean() if len(pos) else v))
    base = np.log(r.var()) - s2 / 2

    def sim(n, g):
        h = np.empty(n)
        x = g.normal(0, np.sqrt(s2))
        e = g.normal(0, np.sqrt(s2 * (1 - phi**2)), n)
        for i in range(n):
            x = phi * x + e[i]
            h[i] = x
        return r.mean() + np.exp((base + h) / 2) * g.normal(size=n)

    return {"phi": phi, "var_log_variance": s2}, sim


def fit_garch(r):
    from arch import arch_model

    res = arch_model(r * 100, vol="GARCH", p=1, q=1, dist="t").fit(disp="off")
    p = res.params
    mu, w, a, b, nu = (p[k] for k in ("mu", "omega", "alpha[1]", "beta[1]", "nu"))

    def sim(n, g, burn=500):
        z = g.standard_t(nu, n + burn) * np.sqrt((nu - 2) / nu)
        v, out = w / max(1e-3, 1 - a - b), np.empty(n + burn)
        for i in range(n + burn):
            out[i] = np.sqrt(v) * z[i]
            v = w + a * out[i] ** 2 + b * v
        return (mu + out[burn:]) / 100

    return {**p.to_dict(), "persistence": a + b}, sim


BASELINES = {"Random walk (zero mean)": fit_random_walk, "Geometric Brownian motion": fit_gaussian, "Historical resampling (i.i.d.)": fit_resample, "Stochastic volatility (AR(1))": fit_sv, "GARCH(1,1)-t": fit_garch}


# ------------------------------------------------------------------ ABM through the one authoritative engine
def set_path(cfg, path, v):
    *ks, last = path.split(".")
    for k in ks:
        cfg = cfg[int(k)] if isinstance(cfg, list) else cfg[k]
    if isinstance(cfg, list):
        cfg[int(last)] = v
    else:
        if last not in cfg:
            raise SystemExit(f'error: unknown config path "{path}"')
        cfg[last] = v


def abm_returns(base: dict, params: list[dict], thetas: np.ndarray, seeds: list[int], burn: int = 0) -> list[list[np.ndarray]]:
    """Daily close-to-close log returns (and volumes) for every parameter vector and seed, without the first `burn` days."""
    lines = []
    for th in thetas:
        for s in seeds:
            c = json.loads(json.dumps(base))
            for p, v in zip(params, th):
                for path in p["paths"]:
                    set_path(c, path, float(v))
            c["seed"] = int(s)
            lines.append(json.dumps(c))
    with tempfile.NamedTemporaryFile("w", suffix=".ndjson") as f:
        f.write("\n".join(lines))
        f.flush()
        p = subprocess.run(["node", str(paths.REPO / "cli/polisim.ts"), "batch", f.name], capture_output=True, text=True)
    if p.returncode:
        raise SystemExit(f"error: simulation batch failed: {p.stderr[-500:]}")
    res = [None] * len(lines)
    for l in p.stdout.splitlines():
        o = json.loads(l)
        if "error" in o:
            raise SystemExit(f"error: simulation failed: {o['error'][:500]}")
        res[o["index"]] = (np.diff(np.log([x["close"] for x in o["daily"]]))[burn:], np.array([x["volume"] for x in o["daily"]], float)[burn:])
    k = len(seeds)
    return [res[i * k : (i + 1) * k] for i in range(len(thetas))]


def _mean_moments(paths_):
    return np.nanmean([moments(r) for r, _ in paths_], axis=0)


def calibrate(plan_path: str) -> dict:
    plan = paths.read_json(plan_path)
    man, df = data.load(plan["dataset_id"])
    if man["kind"] not in ("ohlcv", "index"):
        raise SystemExit("error: calibration needs a dated daily price dataset")
    failed_checks = [q["id"] for q in paths.read_json(paths.DATASETS / plan["dataset_id"] / "quality.json") if q["severity"] == "error"]
    if missing := sorted(set(failed_checks) - set(plan.get("accepted_findings", {}))):
        raise SystemExit(f"error: the dataset fails these checks: {', '.join(missing)}. Fix the source, or state in the plan's accepted_findings why each does not matter here.")
    g = df[df["symbol"] == plan["symbol"]].dropna(subset=["close"]).sort_values("date").drop_duplicates("date")
    px = g.set_index("date")["close"]
    r = np.log(px).diff().dropna()
    splits = {k: r[a:b] for k, (a, b) in plan["splits"].items()}
    order = [splits[k] for k in ("train", "validation", "test")]
    if any(len(s) < 250 for s in order) or not (order[0].index[-1] < order[1].index[0] and order[1].index[-1] < order[2].index[0]):
        raise SystemExit("error: splits must be consecutive, non-overlapping and hold at least 250 returns each")
    rng = np.random.default_rng(plan["seed"])
    n = {k: len(v) for k, v in splits.items()}
    target = {k: moments(v.to_numpy()) for k, v in splits.items()}
    se = {k: np.std([moments(b) for b in block_bootstrap(v.to_numpy(), len(v), 400, rng)], axis=0, ddof=1) for k, v in splits.items()}
    params, base = plan["parameters"], plan["base_config"]
    lo, hi = np.array([p["bounds"][0] for p in params]), np.array([p["bounds"][1] for p in params])

    # Stage 1: Sobol design over the full box. Stage 2: denser design around the best region. Same seeds throughout (CRN).
    seeds, burn = plan["fit_seeds"], int(plan.get("burn_in_days", 0))
    X = lo + (hi - lo) * qmc.Sobol(len(params), seed=plan["seed"]).random(plan["design_points"])
    sims = abm_returns(base, params, X, seeds, burn)
    M = np.array([_mean_moments(s) for s in sims])
    J = np.array([score(m, target["train"], se["train"])[0] for m in M])
    top = X[np.argsort(J)[: max(3, len(X) // 10)]]
    l2, h2 = np.maximum(lo, top.min(0) - 0.05 * (hi - lo)), np.minimum(hi, top.max(0) + 0.05 * (hi - lo))
    X2 = l2 + (h2 - l2) * qmc.Sobol(len(params), seed=plan["seed"] + 1).random(plan["refine_points"])
    M2 = np.array([_mean_moments(s) for s in abm_returns(base, params, X2, seeds, burn)])
    J2 = np.array([score(m, target["train"], se["train"])[0] for m in M2])
    Xa, Ma, Ja = np.vstack([X, X2]), np.vstack([M, M2]), np.r_[J, J2]
    ok = np.isfinite(Ja)
    Xa, Ma, Ja = Xa[ok], Ma[ok], Ja[ok]
    best = Xa[np.argmin(Ja)]

    # Identifiability: local moment Jacobian by regression on the nearest design points, in units of (moment SE) per (parameter range).
    U = (Xa - lo) / (hi - lo)
    near = np.argsort(((U - (best - lo) / (hi - lo)) ** 2).sum(1))[: max(4 * len(params), len(U) // 3)]
    A = np.c_[np.ones(len(near)), U[near] - (best - lo) / (hi - lo)]
    Jac = np.linalg.lstsq(A, Ma[near] / se["train"], rcond=None)[0][1:].T
    fisher = Jac.T @ Jac
    ev = np.linalg.eigvalsh(fisher)
    cov = np.linalg.pinv(fisher)
    ident = []
    for i, p in enumerate(params):
        within = Xa[Ja <= Ja.min() + stats.chi2.ppf(0.95, len(MOMENTS)), i]
        width = float((within.max() - within.min()) / (hi[i] - lo[i]))
        ident.append({"parameter": p["name"], "estimate": best[i], "bounds": p["bounds"], "approx_se": float(np.sqrt(cov[i, i]) * (hi[i] - lo[i])), "acceptable_range": [float(within.min()), float(within.max())], "acceptable_share_of_bounds": width, "at_bound": bool(min(best[i] - lo[i], hi[i] - best[i]) < 0.03 * (hi[i] - lo[i])), "identified": bool(width < 0.5)})

    # Out-of-sample comparison: each model simulates many paths of the evaluation length.
    ev_seeds = [int(s) for s in np.random.default_rng(plan["seed"] + 99).integers(1, 2**31, plan["eval_paths"])]
    longest = max(n.values())
    b2 = json.loads(json.dumps(base))
    b2["calendar"]["tradingDays"] = min(2600, longest + burn + 1)
    abm = abm_returns(b2, params, np.array([best, [np.nan] * len(params)])[:1], ev_seeds, burn)[0]
    tr = splits["train"].to_numpy()
    models, sim_store = {}, {"ABM (calibrated)": lambda k: [p[: n[k]] for p, _ in abm]}
    fitted = {"ABM (calibrated)": {p["name"]: v for p, v in zip(params, best)}}
    for name, fit in BASELINES.items():
        par, sim = fit(tr)
        fitted[name] = par
        sim_store[name] = lambda k, sim=sim, name=name: [sim(n[k], np.random.default_rng([plan["seed"], int(hashlib.sha256(name.encode()).hexdigest()[:8], 16), i])) for i in range(200)]
    crit = float(stats.chi2.ppf(0.95, len(MOMENTS)))
    for name, f in sim_store.items():
        models[name] = {"parameters": fitted[name], "n_free_parameters": len(params) if name.startswith("ABM") else len(fitted[name]) if "resampling" not in name else 0}
        for k in splits:
            ms = np.array([moments(p) for p in f(k)])
            mean = np.nanmean(ms, axis=0)
            joint = np.sqrt(se[k] ** 2 + np.nanvar(ms, axis=0, ddof=1) / len(ms))
            J_, z = score(mean, target[k], joint)
            models[name][k] = {"distance": J_, "z": dict(zip(MOMENTS, z)), "simulated": dict(zip(MOMENTS, mean)), "simulated_90": {m: list(np.nanquantile(ms[:, i], [0.05, 0.95])) for i, m in enumerate(MOMENTS)}, "within_critical": J_ <= crit}
    rank = {k: sorted(models, key=lambda m: models[m][k]["distance"]) for k in splits}
    a = models["ABM (calibrated)"]
    failed = [m for m in MOMENTS if abs(a["test"]["z"][m]) > 1.96]
    # A joint rejection is a rejection, however many single moments happen to match.
    status = "validated against these moments" if a["test"]["within_critical"] else f"not validated ({len(MOMENTS) - len(failed)} of {len(MOMENTS)} moments matched)"

    # Volume-volatility relation, only where the data has volume. Not a calibration target.
    vv = None
    if "volume" in g and (g["volume"] > 0).all():
        lv = np.log(g.set_index("date")["volume"]).diff().dropna().loc[plan["splits"]["test"][0] : plan["splits"]["test"][1]]
        emp = np.corrcoef(np.abs(splits["test"].loc[lv.index]), lv)[0, 1]
        s = [np.corrcoef(np.abs(p[v[1:] * v[:-1] > 0]), np.diff(np.log(np.where(v > 0, v, np.nan)))[v[1:] * v[:-1] > 0])[0, 1] for p, v in abm]
        vv = {"empirical_test": emp, "abm_mean": float(np.nanmean(s)), "abm_90": [float(x) for x in np.nanquantile(s, [0.05, 0.95])], "definition": "corr(|r_t|, change in log volume)"}

    id = paths.safe_id(f"{plan['name']}-{hashlib.sha256(json.dumps(plan, sort_keys=True).encode()).hexdigest()[:12]}")
    prior = [q for q in (paths.HOME / "calibrations").glob("*/result.json") if q.parent.name != id and (lambda o: o["plan"]["dataset_id"] == plan["dataset_id"] and o["plan"]["symbol"] == plan["symbol"] and o["plan"]["splits"]["test"] == plan["splits"]["test"])(paths.read_json(q))]
    d = paths.HOME / "calibrations" / id
    res = {
        "schema": "polisim.calibration/1", "id": id, "created_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "plan": plan, "dataset": {k: man[k] for k in ("dataset_id", "source", "checksum_sha256", "first_observation", "last_observation", "notes")}, "universe_note": man["notes"],
        "moments": MOMENT_INFO, "n": n, "empirical": {k: dict(zip(MOMENTS, target[k])) for k in splits}, "moment_se": {k: dict(zip(MOMENTS, se[k])) for k in splits},
        "objective": "Sum of squared (simulated - empirical moment) / moment SE. Fit: train SEs from a 40-day moving-block bootstrap. Evaluation adds simulation error.", "critical_value_95": crit,
        "fit": {"evaluations": len(Ja), "best_distance_train": float(Ja.min()), "best": dict(zip([p["name"] for p in params], best))},
        "identifiability": {"parameters": ident, "fisher_condition_number": float(ev[-1] / max(ev[0], 1e-12)), "jacobian": Jac.tolist(), "note": "acceptable_range spans all evaluated points within the 95% chi-square cutoff of the optimum. A range above half the bounds means the data barely constrain the parameter."},
        "models": models, "ranking": rank, "verdict": {"status": status, "failed_moments_test": failed, "test_window_used_before": len(prior), "independent_test": len(prior) == 0, "scope": f"Daily close-to-close returns of {plan['symbol']} only. No claim about spreads, depth, intraday behaviour, single stocks or any policy."}, "volume_volatility": vv,
    }
    paths.write_json(d / "result.json", res)
    lab = {"ABM": abm[0][0][: n["test"]], "GARCH(1,1)-t": sim_store["GARCH(1,1)-t"]("test")[0]}
    ac = lambda x: [float(np.corrcoef(np.abs(x[k:]), np.abs(x[:-k]))[0, 1]) for k in range(1, 41)]
    avg = lambda ps: np.mean([ac(p) for p in ps], axis=0)
    figures.acf_plot([("Empirical (test)", ac(splits["test"].to_numpy())), ("ABM", avg(sim_store["ABM (calibrated)"]("test"))), ("GARCH(1,1)-t", avg(sim_store["GARCH(1,1)-t"]("test")[:40]))], 1.96 / np.sqrt(n["test"]), d / "acf_abs", "Autocorrelation of |return|")
    rows = pd.DataFrame([{"Model": m, **{k.capitalize(): f"{models[m][k]['distance']:.1f}" for k in splits}} for m in rank["test"]])
    rows.to_csv(d / "comparison.csv", index=False)
    from .analyze import latex

    paths.write_text(d / "comparison.tex", latex(rows, f"Moment distance by model and window (lower is better; 95% critical value {crit:.1f}). Models fitted on the training window only.", "comparison"))
    return res
