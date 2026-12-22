# Calibration methodology

## Method

Simulated method of moments with a protocol fixed before fitting (`research/polisim_research/calibrate.py`).

1. Split the daily series by date into train, validation and test.
2. On **train only**, choose the parameters that bring six simulated moments closest to the data: standard deviation, log excess kurtosis, inverse Hill tail index, lag-1 autocorrelation, and mean autocorrelation of absolute returns at lags 1-5 and 6-20.
3. Weights are inverse squared standard errors from a 40-day block bootstrap (diagonal, 400 samples).
4. Search: a Sobol design over the whole box, then a denser one around the best region, with the same seeds throughout.
5. Fit the baselines on the same training data: random walk, geometric Brownian motion, i.i.d. resampling, AR(1) stochastic volatility, GARCH(1,1) with t errors.
6. Score all models on validation and then on test. The result records how often that test window was used before; only a first use counts as independent.

**Verdict.** The distance is compared with the 95% chi-square value for six moments (12.6). Because the weights ignore correlation between moments, this is an approximate yardstick, not an exact test.

**Identifiability.** For each parameter: the range of design points that fit about as well as the best, whether the estimate sits at a bound, and the condition number of the approximate information matrix.

## What this can and cannot support

Daily closes can only discipline daily returns. They say nothing about spreads, depth, order flow or anything intraday. Those need order-book data, which this project does not have.

## Result: S&P 500, 1999-2018

Run `sp500-daily-779a38a474d0`, plan `research/plans/sp500-daily.json`, outputs in `research/benchmarks/sp500-daily-779a38a474d0/`. The series ships with the Python package `arch`; it is a US index, used because no licensed Vietnamese price history could be reached.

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

1. Obtain a licensed Vietnamese daily history with corporate actions and delisted companies, and repeat this protocol.
2. Add a burn-in period and time-varying fundamental volatility, then calibrate against a **new** test window.
3. For any claim about spreads or depth, obtain order-book data.
