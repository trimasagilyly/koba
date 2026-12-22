# Calibration methodology, version 1

**Phase I method and results, kept unchanged as history.** Replaced by [CALIBRATION_PROTOCOL_V2.md](CALIBRATION_PROTOCOL_V2.md), which explains what was wrong here.

## Method

Simulated method of moments with a protocol fixed before fitting (`research/polisim_research/calibrate.py`).

1. Split the daily series by date into train, validation and test.
2. On **train only**, choose the parameters that bring six simulated moments closest to the data: standard deviation, log excess kurtosis, inverse Hill tail index, lag-1 autocorrelation, and mean autocorrelation of absolute returns at lags 1-5 and 6-20.
3. Weights are inverse squared standard errors from a 40-day block bootstrap (diagonal, 400 samples).
4. If the plan sets `burn_in_days`, the first simulated days are discarded.
5. Search: a Sobol design over the whole box, then a denser one around the best region, with the same seeds throughout.
6. Fit the baselines on the same training data: random walk, geometric Brownian motion, i.i.d. resampling, AR(1) stochastic volatility, GARCH(1,1) with t errors.
7. Score all models on validation and then on test. The result records how often that test window was used before; only a first use counts as independent.

**Verdict.** The distance is compared with the 95% chi-square value for six moments (12.6). Because the weights ignore correlation between moments, this is an approximate yardstick, not an exact test.

A joint rejection is reported as "not validated", however many single moments match. A dataset that fails a quality check is refused unless the plan accepts that check by name with a reason.

**Identifiability.** For each parameter: the range of design points that fit about as well as the best, whether the estimate sits at a bound, and the condition number of the approximate information matrix.

## What this can and cannot support

Daily closes can only discipline daily returns. They say nothing about spreads, depth, order flow or anything intraday. Those need order-book data, which this project does not have.

## Result: VN-Index, 2017-2026

Run `vnindex-daily-073fc7ddf43b`, plan `research/plans/vnindex-daily.json`, outputs in `research/benchmarks/`. The plan was committed (2855879) before any return statistic of the series was computed. It uses the moments, parameters and bounds of the S&P 500 plan. One change was made because of that earlier failure: 250 days of burn-in.

**Data.** 2,328 daily closes from the chart service of VNDIRECT, 2017-08-24 to 2026-12-22. It is unofficial and its terms are unverified, so the prices are **not** in this repository.

- One record fails a check: on 2020-09-29 the low is above the close. Only closes are used. The record was not changed.
- A second source (cafef.vn) offered only the last 12 months. 246 of 248 closes agree within 0.05%. Two differ: 2026-03-04 (1818.27 against 1767.46) and 2026-07-31 (1735.78 against 1744.66). Using the other values changes the observed test moments only slightly (for example standard deviation 0.0116 instead of 0.0115).
- Closes before December 2025 were not cross-checked.

**The model is rejected. Status: not validated (3 of 6 moments matched).**

| Model | Train 2017-2021 | Validation 2022-2023 | Test 2024-2026 |
|---|---|---|---|
| i.i.d. resampling | 76.2 | 53.9 | 20.2 |
| GARCH(1,1)-t | 41.1 | 33.4 | 22.3 |
| **Agent-based model** | **65.3** | **50.1** | **29.7** |
| Stochastic volatility | 20.5 | 5.0 | 30.8 |
| Geometric Brownian motion | 205.1 | 71.5 | 86.7 |
| Random walk | 208.8 | 72.4 | 87.4 |

Critical value 12.6. Every model is rejected on test. Stochastic volatility passes on validation.

| Test moment | Observed | Simulated | Matched |
|---|---|---|---|
| Standard deviation | 0.0115 | 0.0151 | no |
| Log excess kurtosis | 2.16 | 1.81 | yes |
| Inverse tail index | 0.41 | 0.32 | yes |
| Lag-1 autocorrelation | 0.106 | -0.037 | no |
| Clustering, lags 1-5 | 0.172 | 0.031 | no |
| Clustering, lags 6-20 | 0.035 | -0.001 | yes, but the model shows none |

- On test the model clearly beats the random walk and geometric Brownian motion, which have no fat tails, and stochastic volatility by a hair, which was far better on validation. Simple resampling of past returns does better than the model, so this is weak evidence.
- Its fat tails come largely from jumps that are imposed on the fundamental value, not from trading.
- **It produces almost no volatility clustering**, which is the most robust feature of real returns.
- Momentum order size and noise activity are not identified by daily closes. The condition number is 159.
- With burn-in, simulated volatility is stable across windows (0.0149 to 0.0153).
- The volume-volatility correlation is 0.208 observed and 0.173 simulated (90% range 0.127-0.212).

Calibrated values are not used as defaults, and the parameters were not changed after the test.

## Result: S&P 500, 1999-2018

Run `sp500-daily-779a38a474d0`, plan `research/plans/sp500-daily.json`, outputs in `research/benchmarks/sp500-daily-779a38a474d0/`. The series ships with the Python package `arch`; it is a US index, used first because no Vietnamese history could be reached at the time.

**The model failed. Status: not validated.**

| Model | Train 1999-2010 | Validation 2011-2014 | Test 2015-2018 |
|---|---|---|---|
| GARCH(1,1)-t | 18.3 | 13.5 | 39.0 |
| Stochastic volatility | 27.8 | 15.7 | 48.4 |
| i.i.d. resampling | 107.7 | 50.6 | 130.2 |
| Geometric Brownian motion | 159.7 | 75.7 | 177.9 |
| Random walk | 158.7 | 75.9 | 178.8 |
| **Agent-based model** | **28.7** | **72.4** | **188.2** |

Lower is better. The critical value is 12.6; every model exceeds it in every window.

- The agent-based model is last of six on test, behind a plain random walk. On train it is third.
- It fails five of six test moments. Only the tail index matches.
- Simulated daily volatility is 0.0182 against 0.0086 observed. The test years were calm; a model fitted to 1999-2010 with constant fundamental volatility cannot adapt.
- Simulated returns reverse too much (lag-1 autocorrelation -0.183 against -0.009), and volatility clusters too little (0.083 against 0.249).
- Simulated volatility is higher in the first 1,006 days than over longer runs. The model has a start-up transient, and there is no burn-in option.
- Jump frequency sits at its bound and is not identified. The condition number is 269.

The parameters were **not** adjusted after seeing the test window, and the calibrated values are not used as defaults.

## Next steps, in order

1. Add a mechanism that can create volatility clustering (time-varying fundamental volatility or changing trader activity). Then calibrate against data **not used here**; the 2024-2026 window is spent.
2. Obtain a licensed Vietnamese stock history with corporate actions and delisted companies.
3. For any claim about spreads or depth, obtain order-book data.
