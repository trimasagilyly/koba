# Validation report

**Phase I report, kept as history.** The current state is in [INDEPENDENT_VALIDATION_V2.md](INDEPENDENT_VALIDATION_V2.md) (still not validated) and [SETTLEMENT_ROBUSTNESS_V2.md](SETTLEMENT_ROBUSTNESS_V2.md). The settlement numbers below were computed **without a warm-up**. Most of the depth effect is a start-up artefact and should not be cited.

Three different questions, answered separately.

## 1. Does the software do what it says? Largely yes

| Evidence | Result |
|---|---|
| Engine, accounting, matching, experiment and documentation tests (`npm test`) | 74 of 74 pass |
| Data, statistics, calibration and full-workflow tests (`npm run test:py`) | 35 of 35 pass |
| Browser test of every section (`npm run test:ui`) | 18 of 18 steps pass |
| Cash and share conservation, checked at every simulated day close | 0 violations in 2,920 study runs |
| Statistical tests: size under no effect, interval coverage, power | match nominal values within Monte Carlo error |
| Multiplicity corrections | equal to statsmodels |
| Diagnostics | separate i.i.d. from GARCH data; recover a known tail index |
| Original defects | reproduced by tests on the frozen original code |

The workflow test imports a file, checks it, configures a market, runs an experiment, analyses it, exports the package, and reproduces it from the package alone.

## 2. Are results reproducible? Yes, on one machine

See [REPRODUCIBILITY.md](REPRODUCIBILITY.md).

## 3. Does the model resemble a real market? Not well enough

| Target | Status |
|---|---|
| S&P 500 daily returns, 2015-2018 held out | **Failed.** 5 of 6 moments rejected; last of 6 models |
| Volume-volatility correlation | Consistent. S&P 500: 0.164 observed, 0.214 simulated (0.149-0.266). VN-Index: 0.208 observed, 0.173 simulated (0.127-0.212). One easy check, not validation |
| VN-Index daily returns, 2024-2026 held out, plan committed in advance | **Failed.** 3 of 6 moments rejected; third of 6 models. Almost no volatility clustering |
| Single Vietnamese stocks | Not attempted: no licensed, corporate-action-checked history |
| Spreads, depth, order flow, anything intraday | Not attempted: no order-book data |
| Effect of the 2022 settlement change | Not attempted. It would need event-study data and a separate causal design |

**Any statement from this software is about the model, not about a market.**

## Settlement benchmark

Synthetic securities, 500 traders, 10 days unless stated. Difference from T+2 (13:00) with 95% intervals.

### Settlement only (200 replications)

| Outcome | T+2 mean | T+1 | T+0 |
|---|---|---|---|
| Quoted spread, bps | 44.2 | -0.13 [-0.25, -0.00] | -0.35 [-0.47, -0.22] |
| Depth, best 5 levels, m VND | 4,985 | +332 [310, 355] | +348 [325, 371] |
| Realised volatility, per day | 0.0181 | -0.00080 [-0.00097, -0.00065] | -0.00090 [-0.00107, -0.00073] |
| Pricing error, bps | 90.5 | -0.76 [-1.36, -0.16] | -1.64 [-2.30, -0.97] |
| Change in Gini | -0.000050 | -0.000015 [-0.000023, -0.000007] | -0.000012 [-0.000020, -0.000003] |
| Flash crashes per run | 0.395 | -0.015 [-0.105, 0.075] | -0.050 [-0.130, 0.030] |

In this model, faster settlement gives about 7% more depth and 5% less volatility, a spread narrower by under 1%, and no detectable change in flash crashes. The Gini change is statistically detectable and economically nil (0.44 against a movement in the fifth decimal). T+1 captures most of the depth and volatility effect.

The mechanism is mechanical: fewer orders are blocked by unsettled assets, so more orders rest in the book.

### Settlement or assumed behaviour? (200 replications)

| Outcome | T+0 only | Assumed behaviour only | Both |
|---|---|---|---|
| Quoted spread | -0.8% | -9.2% | -10.0% |
| Depth | +7.0% | +13.2% | +21.9% |
| Realised volatility | -5.0% | -27.7% | -31.6% |
| Turnover | +0.7% | +14.5% | +16.0% |

"Assumed behaviour" is what the original PoliSim changed silently when T+0 was chosen: more noise trading, tighter maker quotes, more aggressive momentum. Most of the combined effect comes from those assumptions, not from settlement.

### Does it depend on conditions? (7 factors, 40 replications)

6 of 35 primary interactions survive correction. The gains from T+0 are larger when makers are less risk-averse (depth +429 against +62), when trading is more active (depth +333 against +159) and, for volatility, with the wider price band. The effect on depth is also slightly larger with a liquidity shock (+262 against +229). Maker number, wealth dispersion and costs show no reliable interaction.

### Another population and a longer horizon (60 replications, exploratory)

With all nine strategies, the directions for spread, depth, volatility and pricing error are the same. The sizes shrink with the horizon:

| T+0 minus T+2 | 10 days | 30 days |
|---|---|---|
| Quoted spread, bps | -2.08 | -0.78 |
| Depth, m VND | +437 | +181 |
| Realised volatility | -0.0043 | -0.0020 |

Turnover changes sign compared with the main study. Part of the short-horizon effect is a start-up transient. **Signs look stable across these variants; magnitudes do not.**

Files: `research/benchmarks/`.
