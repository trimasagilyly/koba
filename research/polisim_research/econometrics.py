"""Time-series diagnostics. Every function reports its assumptions and refuses samples that are too short."""
from __future__ import annotations

import numpy as np
import pandas as pd
from scipy import stats
from statsmodels.stats.diagnostic import acorr_ljungbox, het_arch
from statsmodels.tsa.stattools import acf, adfuller


def _check(r, n, what):
    r = np.asarray(r, float)
    if not np.isfinite(r).all():
        raise ValueError(f"{what}: input contains missing values")
    if len(r) < n:
        raise ValueError(f"{what}: needs at least {n} observations, got {len(r)}")
    return r


def hill(r, tail=0.05) -> float:
    """Hill tail index of |r|. Lower = heavier tails; about 3 is typical of daily equity returns."""
    x = np.sort(np.abs(r))[::-1]
    k = max(5, int(len(x) * tail))
    return float(k / np.sum(np.log(x[:k] / x[k])))


def diagnostics(r, lags=10) -> dict:
    r = _check(r, 100, "diagnostics")
    jb = stats.jarque_bera(r)
    lb, lb2 = (acorr_ljungbox(x, lags=[lags])["lb_pvalue"].iloc[0] for x in (r, r**2))
    a, b = acf(r, nlags=20), acf(np.abs(r), nlags=20)
    return {
        "n": len(r), "mean": r.mean(), "sd": r.std(ddof=1), "skew": stats.skew(r), "excess_kurtosis": stats.kurtosis(r), "hill_tail_index": hill(r),
        "jarque_bera_p": jb.pvalue, "ljung_box_p": lb, "ljung_box_sq_p": lb2, "arch_lm_p": het_arch(r - r.mean(), nlags=lags)[1], "adf_p": adfuller(r)[1],
        "acf_returns": a[1:].tolist(), "acf_abs_returns": b[1:].tolist(), "acf_band95": 1.96 / np.sqrt(len(r)),
        "assumptions": f"Returns treated as one stationary series; tests use {lags} lags. Hill uses the largest 5% of |returns|. The ACF band assumes i.i.d. returns.",
    }


def risk(r, horizon: str, levels=(0.95, 0.99)) -> dict:
    """Historical-simulation risk. `horizon` must name the period of one observation, e.g. '1 trading day'."""
    r = _check(r, 100, "risk")
    w = np.exp(np.cumsum(r))
    out = {"horizon": horizon, "method": "historical simulation on log returns, no scaling across horizons", "max_drawdown": float(np.max(1 - w / np.maximum.accumulate(np.r_[1, w])[1:])), "downside_deviation": float(np.sqrt(np.mean(np.minimum(r, 0) ** 2)))}
    for l in levels:
        q = np.quantile(r, 1 - l)
        out[f"var_{l:g}"], out[f"es_{l:g}"] = -q, -r[r <= q].mean()
        out[f"tail_n_{l:g}"] = int((r <= q).sum())
    return out


def garch(r, dist="t") -> dict:
    """GARCH(1,1) with constant mean by maximum likelihood (percent returns internally)."""
    from arch import arch_model

    r = _check(r, 500, "GARCH")
    res = arch_model(r * 100, vol="GARCH", p=1, q=1, dist=dist).fit(disp="off")
    z = res.std_resid[np.isfinite(res.std_resid)]
    pers = res.params["alpha[1]"] + res.params["beta[1]"]
    return {"converged": res.convergence_flag == 0, "params": res.params.to_dict(), "std_errors": res.std_err.to_dict(), "persistence": pers, "stationary": bool(pers < 1), "aic": res.aic, "bic": res.bic, "resid_arch_lm_p": het_arch(z, nlags=10)[1], "resid_ljung_box_p": acorr_ljungbox(z, lags=[10])["lb_pvalue"].iloc[0], "assumptions": f"Constant conditional mean; {dist}-distributed innovations; robust standard errors."}


def ols(y: pd.Series, X: pd.DataFrame, hac_lags: int | None = None) -> dict:
    """OLS with heteroskedasticity-robust (HC3) or Newey-West errors."""
    import statsmodels.api as sm
    from statsmodels.stats.outliers_influence import variance_inflation_factor

    XX = sm.add_constant(X)
    if len(y) < 10 * XX.shape[1]:
        raise ValueError(f"OLS: {len(y)} observations are too few for {XX.shape[1]} parameters")
    m = sm.OLS(y, XX).fit(cov_type="HAC", cov_kwds={"maxlags": hac_lags}) if hac_lags else sm.OLS(y, XX).fit(cov_type="HC3")
    return {"n": int(m.nobs), "r2": m.rsquared, "coef": m.params.to_dict(), "se": m.bse.to_dict(), "p": m.pvalues.to_dict(), "ci": {k: list(v) for k, v in m.conf_int().T.items()}, "vif": {c: variance_inflation_factor(XX.values, i) for i, c in enumerate(XX.columns) if c != "const"}, "errors": f"Newey-West({hac_lags})" if hac_lags else "HC3"}


def var_model(df: pd.DataFrame, max_lags=10) -> dict:
    """VAR with lag order by BIC, after an ADF check on each series."""
    from statsmodels.tsa.api import VAR

    if len(df) < 200:
        raise ValueError(f"VAR: needs at least 200 observations, got {len(df)}")
    adf = {c: adfuller(df[c])[1] for c in df}
    if bad := [c for c, p in adf.items() if p > 0.05]:
        raise ValueError(f"VAR: unit root not rejected for {bad}; difference the data first")
    res = VAR(df.reset_index(drop=True)).fit(maxlags=max_lags, ic="bic")
    k = max(res.k_ar, 0)
    return {"lags": k, "stable": bool(res.is_stable()) if k else True, "adf_p": adf, "granger_p": {f"{a} -> {b}": res.test_causality(b, [a]).pvalue for a in df for b in df if a != b} if k else {}, "whiteness_p": res.test_whiteness(nlags=k + 5).pvalue, "note": "Granger causality is predictive, not structural."}


def regimes(r, window=20) -> dict:
    """Descriptive volatility regimes: terciles of trailing realised volatility (no model, no forecast)."""
    s = pd.Series(_check(r, 5 * window, "regimes"))
    v = s.rolling(window).std().shift(1)
    q = pd.qcut(v, 3, labels=["low", "mid", "high"])
    return {str(k): {"n": len(g), "mean": g.mean(), "sd": g.std(), "worst": g.min()} for k, g in s.groupby(q, observed=True)}


def report(r, horizon="1 trading day") -> dict:
    out: dict = {"diagnostics": diagnostics(r), "risk": risk(r, horizon), "regimes": regimes(r)}
    try:
        out["garch"] = garch(r)
    except Exception as e:  # reported, not hidden
        out["garch"] = {"error": str(e)}
    return out
