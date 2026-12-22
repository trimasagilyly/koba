"""How often does each joint test reject a TRUE model (size, should be 5%) and a wrong one (power)? Synthetic data only."""
import json, sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from scipy import stats

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from polisim_research.calibrate import MOMENTS, block_bootstrap, moments, score
from polisim_research.calibrate2 import bootstrap_moments, data_covariance_reference, mahalanobis_reference, regularise


def sv(n, g, phi=0.95, s=1.2, sd=0.012):
    h = np.empty(n); x = s * g.normal()
    for i in range(n):
        x = phi * x + np.sqrt(1 - phi**2) * s * g.normal(); h[i] = x
    return sd * np.exp(h / 2 - s**2 / 4) * g.normal(size=n)


def garch(n, g, a=0.1, b=0.87, nu=6, sd=0.012):
    z = g.standard_t(nu, n + 300) * np.sqrt((nu - 2) / nu); v = 1.0; o = np.empty(n + 300)
    for i in range(n + 300):
        o[i] = np.sqrt(v) * z[i]; v = 1 - a - b + a * o[i] ** 2 + b * v
    return sd * o[300:]


iid = lambda n, g: 0.012 * g.standard_t(4, n) / np.sqrt(2)
gauss = lambda n, g: 0.012 * g.normal(size=n)
DGP = {"stochastic volatility": sv, "GARCH(1,1)-t": garch, "independent t(4)": iid, "independent normal": gauss}
CRIT = stats.chi2.ppf(0.95, len(MOMENTS))


def one(a):
    model, truth, n, k = a
    g = np.random.default_rng([k, n, list(DGP).index(model), list(DGP).index(truth)])
    x = DGP[truth](n, g); m = moments(x)
    sims = np.array([moments(DGP[model](n, g)) for _ in range(24)])
    se = np.std([moments(b) for b in block_bootstrap(x, n, 200, g)], axis=0, ddof=1)
    v1 = score(sims.mean(0), m, np.sqrt(se**2 + sims.var(0, ddof=1) / 24))[0]
    boot = bootstrap_moments(x, 300, g)
    return m, v1, np.cov(boot.T)


def study(n, model, truth, reps, P, B=300):
    g = np.random.default_rng([n, 5]); paths = [DGP[model](n, g) for _ in range(B)]
    M = np.array([moments(p) for p in paths]); mu, sc = M.mean(0), np.cov(M.T)
    ref2 = np.array(P.starmap(_ref, [(p, mu, sc, B, i) for i, p in enumerate(paths)]))
    out = P.map(one, [(model, truth, n, k) for k in range(reps)], chunksize=4)
    v1 = np.array([o[1] for o in out])
    pred = np.array([mahalanobis_quick(M, o[0]) for o in out])
    dat = np.array([(1 + np.sum(ref2 >= (o[0] - mu) @ np.linalg.solve(regularise(o[2]) + sc / B, o[0] - mu))) / (B + 1) for o in out])
    f = lambda x: float(np.mean(x))
    return {"n": n, "model_tested": model, "truth": truth, "datasets": reps, "version1_chi_square": f(v1 > CRIT), "predictive": f(pred < 0.05), "data_covariance": f(dat < 0.05), "both_required": f((pred < 0.05) | (dat < 0.05))}


_loo = {}
def mahalanobis_quick(M, m):
    k = id(M)
    if k not in _loo:
        d = lambda x, r: (x - r.mean(0)) @ np.linalg.solve(regularise(np.cov(r.T)), x - r.mean(0))
        _loo[k] = (d, np.array([d(M[i], np.delete(M, i, 0)) for i in range(len(M))]), M)
    d, ref, _ = _loo[k]
    return (1 + np.sum(ref >= d(m, M))) / (len(M) + 1)


def _ref(p, mu, sc, B, i):
    c = np.cov(bootstrap_moments(p, 300, np.random.default_rng([9, i])).T); e = moments(p) - mu
    return e @ np.linalg.solve(regularise(c) + sc / B, e)


if __name__ == "__main__":
    reps = int(sys.argv[1]) if len(sys.argv) > 1 else 200
    rows = []
    with Pool(4) as P:
        for n in (739, 1144):
            for model, truth in [("stochastic volatility", "stochastic volatility"), ("GARCH(1,1)-t", "GARCH(1,1)-t"), ("independent t(4)", "independent t(4)"), ("stochastic volatility", "independent t(4)"), ("independent t(4)", "stochastic volatility"), ("independent normal", "GARCH(1,1)-t"), ("stochastic volatility", "GARCH(1,1)-t")]:
                rows.append(study(n, model, truth, reps, P)); r = rows[-1]
                print(f"{n:5} {model:22} truth {truth:22} v1 {r['version1_chi_square']:.2f}  predictive {r['predictive']:.2f}  data-cov {r['data_covariance']:.2f}  either {r['both_required']:.2f}", flush=True)
    out = Path(__file__).resolve().parents[1] / "benchmarks/phase2/test_size.json"
    out.write_text(json.dumps({"schema": "polisim.study/1", "study": "test size and power", "data": "synthetic", "nominal_level": 0.05, "monte_carlo_se_at_5_percent": float(np.sqrt(0.05 * 0.95 / reps)), "rows": rows}, indent=1) + "\n", encoding="utf8")
