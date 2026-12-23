"""Inference for simulation experiments. The experimental unit is ALWAYS one independent replication, never a tick or trade."""
from __future__ import annotations

import numpy as np
from scipy import stats


def bootstrap_ci(x: np.ndarray, level=0.95, n=5000, seed=12345) -> tuple[float, float]:
    """Percentile bootstrap CI for the mean, resampling replications."""
    x = np.asarray(x, float)
    if len(x) < 2:
        return np.nan, np.nan
    rng = np.random.default_rng(seed)
    m = np.concatenate([x[rng.integers(0, len(x), (500, len(x)))].mean(axis=1) for _ in range(max(1, n // 500))])
    a = (1 - level) / 2
    return tuple(np.quantile(m, [a, 1 - a]))


def one_sample(d: np.ndarray) -> dict:
    """Mean of per-replication differences against zero."""
    d = np.asarray(d, float)
    d = d[np.isfinite(d)]
    n = len(d)
    out = {"n": n, "effect": d.mean() if n else np.nan, "sd": d.std(ddof=1) if n > 1 else np.nan}
    lo, hi = bootstrap_ci(d)
    out |= {"ci_low": lo, "ci_high": hi}
    if n < 2 or out["sd"] == 0:
        return out | {"t": np.nan, "p": 1.0 if n > 1 and out["effect"] == 0 else np.nan, "p_wilcoxon": np.nan, "effect_size": np.nan, "share_positive": float((d > 0).mean()) if n else np.nan, "mde80": np.nan}
    t, p = stats.ttest_1samp(d, 0)
    w = stats.wilcoxon(d).pvalue if n >= 10 else np.nan
    return out | {"t": t, "p": p, "p_wilcoxon": w, "effect_size": out["effect"] / out["sd"], "share_positive": float((d > 0).mean()), "mde80": mde(out["sd"], n)}


def two_sample(a: np.ndarray, b: np.ndarray) -> dict:
    """Unpaired design: mean(b) - mean(a), Welch test, bootstrap CI, Hedges-type standardised effect (pooled SD)."""
    a, b = (np.asarray(v, float)[np.isfinite(v)] for v in (a, b))
    rng = np.random.default_rng(12345)
    boot = [b[rng.integers(0, len(b), len(b))].mean() - a[rng.integers(0, len(a), len(a))].mean() for _ in range(5000)]
    lo, hi = np.quantile(boot, [0.025, 0.975])
    sd = np.sqrt((a.var(ddof=1) + b.var(ddof=1)) / 2)
    t, p = stats.ttest_ind(b, a, equal_var=False)
    return {"n": min(len(a), len(b)), "effect": b.mean() - a.mean(), "sd": sd, "ci_low": lo, "ci_high": hi, "t": t, "p": p, "p_wilcoxon": stats.mannwhitneyu(a, b).pvalue, "effect_size": (b.mean() - a.mean()) / sd if sd else np.nan, "share_positive": np.nan, "mde80": mde(sd * np.sqrt(2), min(len(a), len(b)))}


def mde(sd: float, n: int, alpha=0.05, power=0.8) -> float:
    """Smallest true mean detectable with the given power (normal approximation, two-sided)."""
    return (stats.norm.ppf(1 - alpha / 2) + stats.norm.ppf(power)) * sd / np.sqrt(n)


def holm(p) -> np.ndarray:
    p = np.asarray(p, float)
    out, ok = np.full(len(p), np.nan), np.flatnonzero(np.isfinite(p))
    order = ok[np.argsort(p[ok], kind="stable")]
    run = 0.0
    for i, k in enumerate(order):
        run = max(run, min(1.0, (len(order) - i) * p[k]))
        out[k] = run
    return out


def benjamini_hochberg(p) -> np.ndarray:
    p = np.asarray(p, float)
    out, ok = np.full(len(p), np.nan), np.flatnonzero(np.isfinite(p))
    order = ok[np.argsort(p[ok], kind="stable")][::-1]
    run = 1.0
    for i, k in enumerate(order):
        run = min(run, p[k] * len(order) / (len(order) - i))
        out[k] = run
    return out
