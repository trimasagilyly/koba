"""Calibration protocol, version 2. Method, assumptions and limits: docs/CALIBRATION_PROTOCOL_V2.md. Version 1 is kept unchanged in calibrate.py.

  search     Sobol design, local refinement, then a race: seeds are added only where candidates cannot yet be told apart.
             All candidates share seeds (common random numbers). The final choice uses new, independent seeds.
  objective  (m_sim - m_obs)' W (m_sim - m_obs), W = inverse of the regularised block-bootstrap covariance, corrected for simulation noise.
  test       reference distribution by simulation from the fitted model itself, including parameter uncertainty; no chi-square assumption.
"""
from __future__ import annotations

import datetime as dt, hashlib, json

import numpy as np
import pandas as pd
from scipy import stats
from scipy.stats import qmc

from . import abm, data, paths, registry
from .calibrate import BASELINES, MOMENTS, moments

EXTRA = ["skew", "acf_abs_21_60", "leverage"]
EXTRA_INFO = {"skew": "Skewness of daily returns", "acf_abs_21_60": "Mean autocorrelation of |r|, lags 21-60", "leverage": "Mean correlation of r(t) with |r(t+k)|, k = 1..5; negative = falls raise volatility"}
SHRINK = 0.1


def extra(r: np.ndarray) -> np.ndarray:
    a, c = np.abs(r) - np.abs(r).mean(), r - r.mean()
    s = (a * a).sum()
    return np.array([stats.skew(r), np.mean([(a[k:] * a[:-k]).sum() / s for k in range(21, 61)]), np.mean([(c[:-k] * a[k:]).sum() for k in range(1, 6)]) / np.sqrt((c * c).sum() * s)])


# ------------------------------------------------------------------ inference
def moments_many(X: np.ndarray) -> np.ndarray:
    """`moments` for every row of X at once (same definitions; equality is tested)."""
    n = X.shape[1]
    c = X - X.mean(1, keepdims=True); v = (c * c).sum(1)
    k = n * (c**4).sum(1) / v**2 - 3
    a = np.abs(X); s = -np.partition(-a, m := max(5, int(n * 0.05)), axis=1)[:, : m + 1]; s = -np.sort(-s, axis=1)
    hill = 1 / np.mean(np.log(s[:, :m] / s[:, m : m + 1]), axis=1)
    a = a - a.mean(1, keepdims=True); d = (a * a).sum(1)
    ac = np.stack([np.einsum("ij,ij->i", a[:, h:], a[:, :-h]) / d for h in range(1, 21)])
    return np.column_stack([np.sqrt(v / (n - 1)), np.sign(k) * np.log1p(np.abs(k)), 1 / hill, np.einsum("ij,ij->i", c[:, 1:], c[:, :-1]) / v, ac[:5].mean(0), ac[5:].mean(0)])


def bootstrap_moments(r: np.ndarray, reps: int, rng, block: int = 60) -> np.ndarray:
    """Circular block bootstrap. Blocks are longer than the longest lag used (20), so clustering survives inside a block."""
    n, x = len(r), np.concatenate([r, r])
    k = n // block + 1
    i = (rng.integers(0, n, (reps, k))[:, :, None] + np.arange(block)).reshape(reps, -1)[:, :n]
    return np.concatenate([moments_many(x[q]) for q in np.array_split(i, max(1, reps // 100))])


def regularise(C: np.ndarray, shrink: float = SHRINK) -> np.ndarray:
    """Shrink correlations towards zero; variances are untouched."""
    return (1 - shrink) * C + shrink * np.diag(np.diag(C))


def mahalanobis_reference(sim: np.ndarray, obs: np.ndarray) -> dict:
    """Is `obs` a plausible draw from the cloud `sim`? Each simulated path is scored against the others, exactly as the data are.

    Valid for any distribution of the moments: if the data came from the model, data and paths are exchangeable, so p is uniform.
    """
    sim = sim[np.isfinite(sim).all(1)]
    B = len(sim)

    def d(x, ref):
        e = x - ref.mean(0)
        return float(e @ np.linalg.solve(regularise(np.cov(ref.T)), e))

    t = d(obs, sim)
    ref = np.array([d(sim[i], np.delete(sim, i, 0)) for i in range(B)])
    tail = [2 * min((np.sum(sim[:, j] <= obs[j]) + 1) / (B + 1), (np.sum(sim[:, j] >= obs[j]) + 1) / (B + 1)) for j in range(sim.shape[1])]
    return {"statistic": t, "p": float((1 + np.sum(ref >= t)) / (B + 1)), "critical_95": float(np.quantile(ref, 0.95)), "p_single": [float(min(1, x)) for x in tail], "paths": B}


def data_covariance_reference(sim_paths: list[np.ndarray], obs: np.ndarray, rng, boots: int = 150, obs_boots: int = 1000) -> dict:
    """The version-1 question (how far is the average model path from the data, in units of DATA uncertainty?) with a correct reference:
    every simulated path is treated as if it were the data, with its own bootstrap covariance. More powerful against models that are merely erratic."""
    M = np.array([moments(p) for p in sim_paths])
    mu, sim_cov = M.mean(0), np.cov(M.T)

    def d(m, boot):
        e = m - mu
        return float(e @ np.linalg.solve(regularise(np.cov(boot.T)) + sim_cov / len(M), e))

    t = d(moments(obs), bootstrap_moments(obs, obs_boots, rng))
    ref = np.array([d(M[i], bootstrap_moments(p, boots, rng)) for i, p in enumerate(sim_paths)])
    return {"statistic": t, "p": float((1 + np.sum(ref >= t)) / (len(ref) + 1)), "critical_95": float(np.quantile(ref, 0.95)), "chi_square_95": float(stats.chi2.ppf(0.95, len(mu))), "chi_square_rejection_rate_under_model": float(np.mean(ref > stats.chi2.ppf(0.95, len(mu))))}


# ------------------------------------------------------------------ data
def series(dataset_id: str, symbol: str) -> tuple[dict, pd.Series, pd.Series | None]:
    man, df = data.load(dataset_id)
    g = df[df["symbol"].str.upper() == symbol.upper()].dropna(subset=["close"]).sort_values("date").drop_duplicates("date").set_index("date")
    if not len(g):
        raise SystemExit(f"error: {symbol} is not in dataset {dataset_id}")
    r = np.log(g["close"]).diff().dropna()
    v = np.log(g["volume"]).diff().reindex(r.index) if "volume" in g and (g["volume"] > 0).all() else None
    return man, r, v


def returns_of(run: dict) -> np.ndarray:
    return np.diff(np.log(run["close"][:, 0]))


# ------------------------------------------------------------------ search
class Search:
    """Objective estimates with Monte Carlo error for a growing set of candidates and seeds."""

    def __init__(self, base, model, n, burn, target, W, seeds, log):
        self.base, self.model, self.n, self.burn, self.target, self.W, self.seeds, self.log = base, model, n, burn, target, W, seeds, log
        self.X, self.M, self.runs = [], [], 0

    def add(self, X):
        for x in X:
            self.X.append(np.asarray(x, float)); self.M.append(np.empty((0, len(MOMENTS))))

    def deepen(self, idx, R):
        jobs = [(i, s) for i in idx for s in range(len(self.M[i]), R)]
        cf = [abm.configure(self.base, self.model["set"], self.model["parameters"], self.X[i], self.n + 1, self.burn, self.seeds[s]) for i, s in jobs]
        for (i, _), o in zip(jobs, abm.run(cf)):
            self.M[i] = np.vstack([self.M[i], moments(returns_of(o))])
        self.runs += len(jobs)

    def objective(self, i, R=None):
        m = self.M[i][:R]
        e, S = m.mean(0) - self.target, np.cov(m.T) if len(m) > 1 else np.zeros((len(self.target),) * 2)
        return float(e @ self.W @ e - np.trace(self.W @ S) / len(m))

    def pseudo(self, i, R):
        """Jackknife pseudo-values of the objective, one per seed: their mean is the estimate, their spread its error."""
        m = self.M[i][:R]
        full = self.objective(i, R)
        keep = []
        for s in range(R):
            q = np.delete(m, s, 0); e = q.mean(0) - self.target
            S = np.cov(q.T) if len(q) > 1 else np.zeros((len(self.target),) * 2)
            keep.append(R * full - (R - 1) * (e @ self.W @ e - np.trace(self.W @ S) / len(q)))
        return np.array(keep)

    def race(self, idx, R):
        """Drop candidates that are worse than the leader by more than two standard errors of the paired difference."""
        J = np.array([self.objective(i, R) for i in idx])
        lead = idx[int(np.argmin(J))]; pl = self.pseudo(lead, R); keep, se = [], []
        for i, j in zip(idx, J):
            d = self.pseudo(i, R) - pl; s = d.std(ddof=1) / np.sqrt(R)
            # With few seeds the error estimate itself is unreliable: use the t quantile, not 2.
            if i == lead or j - J.min() <= stats.t.ppf(0.975, R - 1) * s:
                keep.append(i); se.append(s)
        return [i for _, i in sorted(zip([self.objective(i, R) for i in keep], keep))], lead


def fit(plan: dict, name: str, r: np.ndarray, log=print) -> dict:
    model, B = plan["models"][name], plan["budget"]
    P = model["parameters"]
    lo, hi = np.array([p["bounds"][0] for p in P], float), np.array([p["bounds"][1] for p in P], float)
    rng = np.random.default_rng(plan["seed"])
    boot = bootstrap_moments(r, 1000, rng)
    C = np.cov(boot.T); W = np.linalg.inv(regularise(C)); target = moments(r)
    pool = np.random.default_rng(plan["seed"] + 1).integers(1, 2**31, 512)
    s = Search(plan["base_config"], model, min(len(r), plan.get("max_path_days", 10**6)), plan["burn_in_days"], target, W, [int(x) for x in pool[:256]], log)
    n0 = B["design_points"]
    s.add(lo + (hi - lo) * qmc.Sobol(len(P), seed=plan["seed"]).random(n0)); s.deepen(range(n0), 2)
    trace, boxes = [], [(lo, hi, n0)]
    for step in range(B["refinements"]):
        J = np.array([s.objective(i, 2) for i in range(len(s.X))]); top = np.array(s.X)[np.argsort(J)[: max(4, len(J) // (10 + 4 * step))]]
        l2, h2 = np.maximum(lo, top.min(0) - 0.05 * (hi - lo)), np.minimum(hi, top.max(0) + 0.05 * (hi - lo))
        s.add(l2 + (h2 - l2) * qmc.Sobol(len(P), seed=plan["seed"] + 2 + step).random(B["refine_points"])); s.deepen(range(len(s.X)), 2); boxes.append((l2, h2, B["refine_points"]))
        trace.append({"stage": f"refinement {step + 1}", "runs": s.runs, "best_objective": min(s.objective(i, 2) for i in range(len(s.X)))})
    # Race with doubling seeds. Two seeds cannot support a paired error, so the first cut is by rank only.
    idx, R, stop = list(np.argsort([s.objective(i, 2) for i in range(len(s.X))])[: B["race_start"]]), 4, "maximum seeds reached"
    while True:
        cost = sum(max(0, R - len(s.M[i])) for i in idx)
        if s.runs + cost > B["max_runs"]:
            stop = "run budget reached"; R //= 2; break
        s.deepen(idx, R); idx, lead = s.race(idx, R)
        trace.append({"stage": f"race, {R} seeds", "runs": s.runs, "survivors": len(idx), "best_objective": s.objective(lead, R)})
        log(f"  {name}: {R} seeds, {len(idx)} candidates left, objective {s.objective(lead, R):.1f}")
        if len(idx) == 1:
            stop = "one candidate left"; break
        if max(s.pseudo(i, R).std(ddof=1) / np.sqrt(R) for i in idx[:5]) < B["precision"]:
            stop = "leading objectives known to the required precision"; break
        if R * 2 > B["max_seeds"]:
            break
        R *= 2; idx = idx[: max(B["confirm_candidates"], len(idx) // 2)]
    # Confirmation: new seeds decide, so a candidate cannot win because its first seeds were lucky.
    final = idx[: B["confirm_candidates"]]
    c = Search(plan["base_config"], model, s.n, s.burn, target, W, [int(x) for x in pool[256:]], log)
    c.add([s.X[i] for i in final]); c.deepen(range(len(final)), B["confirm_seeds"])
    K = B["confirm_seeds"]; Jc = np.array([c.objective(i) for i in range(len(final))]); win = int(np.argmin(Jc))
    draws = [int(np.argmin([(lambda m: (lambda e: e @ W @ e - np.trace(W @ np.cov(m.T)) / K)(m.mean(0) - target))(c.M[i][q]) for i in range(len(final))])) for q in (rng.integers(0, K, K) for _ in range(500))]
    best = c.X[win]
    # Quasi-posterior: weight exp(-J/2) over everything evaluated, divided by the sampling density of the design.
    X = np.array(s.X); J = np.array([s.objective(i) for i in range(len(X))])
    vol = lambda l, h: np.prod(np.where(h > l, (h - l) / (hi - lo), 1))
    dens = np.array([sum(k / vol(l, h) for l, h, k in boxes if ((x >= l - 1e-12) & (x <= h + 1e-12)).all()) for x in X])
    w = np.exp(-(J - J.min()) / 2) / dens; w /= w.sum()
    q = lambda j, p: float(np.interp(p, np.cumsum(w[np.argsort(X[:, j])]), np.sort(X[:, j])))
    pars = [{"parameter": p["name"], "estimate": float(best[j]), "bounds": p["bounds"], "interval_90": [q(j, 0.05), q(j, 0.95)], "width_share": (q(j, 0.95) - q(j, 0.05)) / (hi[j] - lo[j]) / 0.9, "at_bound": bool(min(best[j] - lo[j], hi[j] - best[j]) < 0.03 * (hi[j] - lo[j]))} for j, p in enumerate(P)]
    for p in pars:
        p["identified"] = bool(p["width_share"] < 0.5 and not p["at_bound"])  # 1 = as wide as the search box: nothing learned
    return {
        "model": name, "description": model["description"], "set": model["set"], "parameters": pars, "theta": [float(x) for x in best], "runs": s.runs + c.runs, "stop_reason": stop, "trace": trace,
        "confirmation": {"seeds": K, "candidates": [{"theta": [float(v) for v in c.X[i]], "search_objective": s.objective(final[i]), "objective": float(Jc[i]), "mc_se": float(c.pseudo(i, K).std(ddof=1) / np.sqrt(K)), "probability_best": draws.count(i) / 500} for i in range(len(final))]},
        "objective": float(Jc[win]), "objective_two_seeds_se": float(np.median([s.pseudo(i, 2).std(ddof=1) / np.sqrt(2) for i in range(len(X))])),
        "target": dict(zip(MOMENTS, target)), "moment_se": dict(zip(MOMENTS, np.sqrt(np.diag(C)))), "moment_correlation": np.corrcoef(boot.T).tolist(), "covariance_condition": [float(np.linalg.cond(np.corrcoef(boot.T))), float(np.linalg.cond(regularise(np.corrcoef(boot.T))))],
        "effective_posterior_points": float(1 / np.sum(w**2)), "design": {"X": X.tolist(), "objective": J.tolist(), "weight": w.tolist(), "moments": [m.mean(0).tolist() for m in s.M], "seeds": [len(m) for m in s.M]},
    }


# ------------------------------------------------------------------ evaluation of fitted models on one window
def model_paths(plan, f, n, count, seed, uncertain=True) -> list[np.ndarray]:
    """Simulated paths of length n; parameters are drawn from the quasi-posterior, or fixed at the estimate."""
    rng = np.random.default_rng(seed)
    X = np.array(f["design"]["X"]) if uncertain else np.array([f["theta"]])
    pick = rng.choice(len(X), count, p=np.array(f["design"]["weight"])) if uncertain else np.zeros(count, int)
    s = rng.integers(1, 2**31, count)
    P = plan["models"][f["model"]]["parameters"]
    return [returns_of(o) for o in abm.run([abm.configure(plan["base_config"], f["set"], P, X[i], n + 1, plan["burn_in_days"], k) for i, k in zip(pick, s)])]


def assess(sim: list[np.ndarray], obs: np.ndarray, seed: int) -> dict:
    M, m = np.array([moments(p) for p in sim]), moments(obs)
    a = mahalanobis_reference(M, m)
    b = data_covariance_reference(sim, obs, np.random.default_rng(seed))
    E, e = np.array([extra(p) for p in sim]), extra(obs)
    x = mahalanobis_reference(E, e)
    return {
        "joint_p": min(1.0, 2 * min(a["p"], b["p"])),  # Bonferroni: 5% error for the pair of tests
        "predictive": {**a, "p_single": dict(zip(MOMENTS, a["p_single"]))}, "data_covariance": b, "observed": dict(zip(MOMENTS, m)), "simulated_mean": dict(zip(MOMENTS, M.mean(0))), "simulated_90": {k: np.quantile(M[:, i], [0.05, 0.95]).tolist() for i, k in enumerate(MOMENTS)},
        "untargeted": {k: {"observed": e[i], "simulated_mean": E[:, i].mean(), "simulated_90": np.quantile(E[:, i], [0.05, 0.95]).tolist(), "p": x["p_single"][i]} for i, k in enumerate(EXTRA)},
    }


def baseline_paths(name, train, n, count, seed):
    par, sim = BASELINES[name](train)
    h = int(hashlib.sha256(name.encode()).hexdigest()[:8], 16)
    return par, [sim(n, np.random.default_rng([seed, h, i])) for i in range(count)]


def run_plan(plan_path: str, only: list[str] | None = None, log=print) -> dict:
    """Fit every model on the development window and score all of them on the check windows. Uses development data only."""
    plan = paths.read_json(plan_path)
    man, r, _ = series(plan["dataset_id"], plan["symbol"])
    fam = registry.identify(np.exp(r.cumsum()), registry.family_of(plan["symbol"]))
    failed = [q["id"] for q in paths.read_json(paths.DATASETS / plan["dataset_id"] / "quality.json") if q["severity"] == "error"]
    if missing := sorted(set(failed) - set(plan.get("accepted_findings", {}))):
        raise SystemExit(f"error: the dataset fails these checks: {', '.join(missing)}. Accept each with a reason in accepted_findings.")
    win = {"fit": plan["fit_window"], **plan["check_windows"]}
    id = paths.safe_id(f"{plan['name']}-{hashlib.sha256(json.dumps(plan, sort_keys=True).encode()).hexdigest()[:12]}")
    d = paths.HOME / "calibrations" / id
    train = r[win["fit"][0] : win["fit"][1]].to_numpy()
    fits, tests = {}, {k: {} for k in win}
    count = plan["budget"]["paths"]
    for name in [m for m in plan["models"] if not only or m in only]:
        f = d / f"fit-{name}.json"
        fits[name] = paths.read_json(f) if f.exists() else fit(plan, name, train, log)
        paths.write_json(f, fits[name])
        for j, (k, (a, b)) in enumerate(win.items()):
            x = r[a:b].to_numpy()
            tests[k][name] = assess(model_paths(plan, fits[name], len(x), count, plan["seed"] + 100 + j), x, plan["seed"] + j)
        log(f"{name:28} " + "  ".join(f"{k}: joint p {tests[k][name]['joint_p']:.3f}, distance {tests[k][name]['data_covariance']['statistic']:.1f}" for k in win))
    pars = {}
    for name in BASELINES:
        for j, (k, (a, b)) in enumerate(win.items()):
            x = r[a:b].to_numpy()
            pars[name], sim = baseline_paths(name, train, len(x), 200, plan["seed"])
            tests[k][name] = assess(sim, x, plan["seed"] + j)
        log(f"{name:28} " + "  ".join(f"{k}: joint p {tests[k][name]['joint_p']:.3f}, distance {tests[k][name]['data_covariance']['statistic']:.1f}" for k in win))
    res = {
        "schema": "polisim.calibration/2", "id": id, "created_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "engine_hash": abm.engine_hash(), "plan": plan, "family": fam,
        "dataset": {k: man[k] for k in ("dataset_id", "source", "checksum_sha256", "first_observation", "last_observation", "notes")}, "role": "development",
        "independence": {k: registry.status(fam, *v) for k, v in win.items()}, "n": {k: len(r[a:b]) for k, (a, b) in win.items()}, "fits": {k: {**v, "design": None} for k, v in fits.items()}, "baseline_parameters": pars, "tests": tests,
    }
    paths.write_json(d / "result.json", res)
    for k, (a, b) in win.items():
        registry.record("development", fam, a, b, f"calibration {id}, window '{k}'", dataset_id=plan["dataset_id"], checksum=man["checksum_sha256"], config_hash=hashlib.sha256(json.dumps(plan["base_config"], sort_keys=True).encode()).hexdigest()) if not any(e.get("purpose") == f"calibration {id}, window '{k}'" for e in registry.ledger()) else None
    return res


# ------------------------------------------------------------------ one-off evaluation on a sealed window
def evaluate(protocol_path: str, log=print) -> dict:
    p = paths.read_json(protocol_path)
    cal = paths.read_json(paths.REPO / p["fit_file"])
    raw = data.PROVIDERS[p["provider"]["id"]].fetch(**{**p["provider"]["options"], "sealed_for": p["window"]})
    df, _ = data.coerce(raw)
    w = next(x for x in registry.config()["sealed"] if x["id"] == p["window"])
    body = hashlib.sha256(df.to_csv(index=False).encode()).hexdigest()
    opened = registry.open_window(protocol_path, {"dataset_id": f"{raw.name} (not stored)", "checksum": body, "source": raw.provenance.source})
    findings = data.validate(df, raw.kind, raw.provenance, dt.date.today(), p.get("band_pct"))
    g = df.dropna(subset=["close"]).sort_values("date").drop_duplicates("date").set_index("date")["close"]
    r = np.log(g).diff().dropna()[w["start"] : w["end"]]
    x, out = r.to_numpy(), {}
    registry.add_fingerprint(w["family"], g[w["start"] : w["end"]])
    plan = cal["plan"]
    train = series(plan["dataset_id"], plan["symbol"])[1][plan["fit_window"][0] : plan["fit_window"][1]].to_numpy()
    for name in p["models"]:
        out[name] = assess(model_paths(plan, cal["fits"][name], len(x), p["paths"], p["seed"]), x, p["seed"])
    for name in BASELINES:
        out[name] = assess(baseline_paths(name, train, len(x), p["paths"], p["seed"])[1], x, p["seed"])
    a = out[p["selected_model"]]
    ok = a["joint_p"] >= p["criteria"]["joint_p_min"]
    res = {"schema": "polisim.evaluation/2", "protocol": p, "opened": opened, "created_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "engine_hash": abm.engine_hash(), "n": len(x), "first": str(r.index[0].date()), "last": str(r.index[-1].date()), "data_findings": findings,
           "verdict": {"passed": bool(ok), "status": "not rejected on this window for these six daily-return moments" if ok else "rejected on this window", "scope": f"Daily close-to-close returns of {w['family']}, {w['start']} to {w['end']}. Says nothing about spreads, depth, intraday behaviour, single securities or settlement policy."}, "tests": out}
    paths.write_json(paths.HOME / "evaluations" / f"{p['name']}.json", res)
    return res
