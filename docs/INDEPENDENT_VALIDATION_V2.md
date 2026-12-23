# Independent validation, version 2

## Selection rule, written before the comparison finished

Written when only the Phase I baseline had complete results and the first news-volatility variant had a fit but no test. Variants and windows: `research/plans/vnindex-v2.json`.

1. A variant is eligible if its joint p on the fitting window (August 2017 to 2021) is at least 0.05.
2. Among the eligible, the one with the highest *smaller* joint p over the two check windows (2022-2023 and 2024-2026) is selected.
3. Differences below 0.05 count as ties. Ties go to the variant with fewer free parameters, then to the lower confirmed objective.
4. If none is eligible, the variant with the lowest confirmed objective is selected and evaluated all the same. The expected outcome is then a rejection.
5. A combined variant (D) is fitted only if one endogenous variant and one exogenous variant repair *different* failed moments.

## Evaluation

- One model, once per window. Parameters come from the fitting window and are not changed.
- First window: **VN-Index, 16 January 2013 to 23 August 2017**. Second: **S&P 500, 2019 to 21 December 2026** (22 December was cut before opening, because its session was not over), same structure, parameters estimated on 1999-2014 with the same procedure.
- Passed means joint p of at least 0.05. The Phase I model and the five statistical baselines are scored on the same windows.
- The result is reported whatever it is.

## Result 1: VN-Index, January 2013 to August 2017

**Rejected. The selected model is not validated.** Joint p 0.010, required 0.05. 1,144 daily returns that no model or person in this project had used before. Protocol `research/protocols/vnindex-final.json`, frozen and committed before opening (`78f24df`); full output `research/benchmarks/phase2/vnindex-final.json`.

| Model | Joint p | Predictive p | Data-covariance p | |
|---|---|---|---|---|
| **B1 log stochastic volatility (selected)** | **0.010** | 0.005 | 0.145 | **rejected** |
| A Phase I baseline | 0.005 | 0.005 | 0.002 | rejected |
| B2 GARCH news | 0.010 | 0.005 | 0.015 | rejected |
| B3 regime switching | 0.035 | 0.017 | 0.249 | rejected |
| C1 attention | 0.010 | 0.005 | 0.045 | rejected |
| C2 strategy switching | 0.005 | 0.002 | 0.202 | rejected |
| C3 order-flow persistence | 0.010 | 0.005 | 0.087 | rejected |
| C4 liquidity withdrawal | 0.005 | 0.002 | 0.080 | rejected |
| Random walk, Brownian motion, i.i.d. resampling | 0.005 | 0.002 | 0.002 | rejected |
| Stochastic volatility, no market | 0.115 | 0.075 | 0.057 | not rejected |
| GARCH(1,1)-t, no market | 0.204 | 0.456 | 0.102 | not rejected |

| Moment | Observed | Phase I | Selected model, mean | p, selected model |
|---|---|---|---|---|
| Daily volatility | 0.010 | 0.013 | 0.014 | **0.04** |
| Fat tails (log excess kurtosis) | 1.51 | 1.31 | 1.96 | **0.03** |
| Inverse tail index | 0.29 | 0.24 | 0.31 | 0.71 |
| Autocorrelation, lag 1 | 0.05 | -0.01 | -0.02 | 0.22 |
| Clustering, lags 1-5 | 0.18 | 0.02 | 0.19 | 0.99 |
| Clustering, lags 6-20 | 0.08 | 0.00 | 0.07 | 0.66 |

Not fitted, only reported: volatility rises after falls in the data (-0.11) but not in the model (0.00, p 0.005). Skewness is -0.62 in the data and -0.02 in the model (p 0.08).

**Reading.**

1. The clustering that Phase I lacked is matched out of sample. It comes from the news process, not from trading.
2. The model fails on the *level* of volatility and on extreme days. 2013-2017 was calmer than the fitting years, and the model allows too little for that. Its parameter ranges are known to be too narrow ([PARAMETER_IDENTIFIABILITY.md](PARAMETER_IDENTIFIABILITY.md)).
3. Two standard statistical models pass where every agent-based variant fails.
4. Four of six single moments match. The joint test decides, as fixed beforehand; counting matches is not the criterion.
5. The window lies *before* the fitting years, because all later Vietnamese data were already used. It is independent, but it is not a forecast.
6. One quality check failed: on 8 June 2015 the high or low contradicts open or close. Only closes were used and nothing was changed.

This window is now spent. VN-Index data from 2000 to 2012 stay sealed.

## Result 2: S&P 500, January 2019 to December 2026

**Not rejected.** Joint p 0.125, required 0.05. 2,003 daily returns. Protocol `research/protocols/sp500-final.json`, frozen and pushed before opening (`5cb3ece`); full output `research/benchmarks/phase2/sp500-final.json`. The quality checks found nothing.

| Model | Joint p | Predictive p | Data-covariance p | |
|---|---|---|---|---|
| A Phase I baseline (partly frozen, see below) | 0.025 | 0.012 | 0.559 | rejected |
| **B1 log stochastic volatility (selected)** | 0.125 | 0.062 | 0.753 | not rejected |
| Random walk (zero mean) | 0.005 | 0.002 | 0.002 | rejected |
| Geometric Brownian motion | 0.005 | 0.002 | 0.002 | rejected |
| Historical resampling (i.i.d.) | 0.005 | 0.002 | 0.022 | rejected |
| Stochastic volatility (AR(1)) | 0.005 | 0.002 | 0.299 | rejected |
| GARCH(1,1)-t | 0.035 | 0.017 | 0.471 | rejected |

The selected model is the only one that is not rejected here. The mechanisms C1-C4, B2 and B3 were not entered: only the choice made on the VN-Index was carried over.

| Moment | Observed | Phase I | Selected model, mean | 90% of simulated paths | p |
|---|---|---|---|---|---|
| Daily volatility | 0.012 | 0.016 | 0.011 | 0.007 to 0.016 | 0.58 |
| Fat tails (log excess kurtosis) | 2.780 | 2.328 | 2.506 | 1.923 to 3.435 | 0.41 |
| Inverse tail index | 0.371 | 0.294 | 0.336 | 0.230 to 0.474 | 0.56 |
| Autocorrelation, lag 1 | -0.155 | 0.035 | -0.001 | -0.087 to 0.088 | 0.02 |
| Clustering, lags 1-5 | 0.364 | 0.125 | 0.224 | 0.073 to 0.384 | 0.17 |
| Clustering, lags 6-20 | 0.229 | 0.089 | 0.178 | 0.046 to 0.328 | 0.63 |

Not fitted, only reported: volatility rises after falls in the data (-0.13) but not in the model (0.00, p 0.005).

**Reading. This is a weak pass.**

1. The negative autocorrelation at lag 1 (-0.155) is not reproduced: single p 0.02. The joint test tolerates it because the other five moments fit.
2. Part of the advantage over GARCH is spread, not accuracy. Both miss the lag-1 autocorrelation on average, but the model's paths scatter more there (90% range 0.175 wide, against 0.127), so the observed value is less extreme for it. On the other moments the two are about equally spread. The stochastic-volatility model is narrower on all six.
3. The margin is thin. After seeing the result I repeated the predictive test without the paths in which trading partly froze (`research/studies/freeze_check.py`). Without paths that have more than 10% unchanged days, p falls from 0.062 to 0.042. The joint value would be about 0.08, still above 0.05. This check was not part of the protocol and does not change the verdict.
4. The Phase I baseline has at least 20% unchanged days in 119 of 400 paths. Its score says little about the model.
5. Prices of one index over eight years are one history. A second history could give another answer.

This window is now spent.

## Both results together

| | VN-Index 2013-2017 | S&P 500 2019-2026 |
|---|---|---|
| Selected model B1 | **rejected** (0.010) | not rejected (0.125) |
| Phase I baseline | rejected (0.005) | rejected (0.025) |
| GARCH(1,1)-t | not rejected (0.204) | rejected (0.035) |
| Stochastic volatility | not rejected (0.115) | rejected (0.005) |

**The model is not validated.** It failed in the market it was chosen for, and passed narrowly in another. No model passes in both. Passing one of two tests is not a success to report on its own.

Not evaluated: cross-asset behaviour (one index security per market; no licensed share history) and the link between volume and volatility (comparable volume was not part of either protocol). In simulations that link is about 0.4 in every variant, so it does not tell them apart.

## A fault found before any sealed data were opened

The first S&P 500 fit (`sp500-v2`) is **invalid and was withdrawn**. The constant-volatility baseline showed clustering of 0.33 over 16 simulated years, although it has no mechanism for it. The cause was the lot size of 100 shares, taken over from Phase I. When the simulated price rose, most traders could no longer afford a lot. The market froze (58% of days without a price change), the price drifted 66% away from value, and the change between frozen and active periods looked like clustering.

- **Repair:** a lot size of 1 for the S&P 500, as shares there trade in single units. In a check with typical parameters the gap between price and value fell from 21-23% to about 1%.
- **Not affected:** the VN-Index fits. Price and value differ by about 1%, and 3 to 5% of days have no price change (`research/benchmarks/phase2/stationarity.json`).
- **Phase I:** its S&P 500 calibration used the same lot size and 2,000-day paths and may have suffered from the same fault. Its result is a failure either way and is not re-scored.

The corrected plan `sp500-v2-lot1.json` was committed before the first window was opened. Structure, moments, budget, seeds and rule are unchanged.

**State of the corrected fit, written before the S&P 500 window was opened** (6 simulated paths of 16 years each). Selected model: mean gap between price and value 6% (about 1% in five paths, 33% in the sixth), 7% of days without a price change; joint p 0.28 on 1999-2014 and 0.40 on 2015-2018, both development data. The Phase I baseline still freezes at its best fit (gap 35%, 24% of days without a change). Its S&P 500 score cannot be interpreted and is reported only for completeness. The uncertainty of both fits rests on about one design point, so their parameter intervals mean nothing.
