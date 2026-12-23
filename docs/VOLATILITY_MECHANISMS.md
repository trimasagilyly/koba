# Volatility clustering: competing mechanisms

Large price moves are followed by large price moves. The Phase I model did not show this. Seven mechanisms were built and compared on the same data with the same procedure. Equations: [SCIENTIFIC_MODEL.md](SCIENTIFIC_MODEL.md), section 8. Method: [CALIBRATION_PROTOCOL_V2.md](CALIBRATION_PROTOCOL_V2.md).

**Two kinds of explanation.** *Exogenous* variants (B) feed news of changing size into the market. If they match the data, the clustering was put in from outside and the market passed it on. *Endogenous* variants (C) keep the news constant, so any clustering must come from trading.

## Result on development data

VN-Index daily returns. Fitted on August 2017 to 2021, checked on two later windows. All three windows were used before, so **this is a choice between variants, not a validation**. A joint p below 0.05 means rejected.

| Variant | Free parameters | Confirmed objective (lower is better) | p, fit window | p, 2022-23 | p, 2024-26 | Clustering, lags 1-5 (observed 0.205) |
|---|---|---|---|---|---|---|
| A Phase I baseline | 4 | 61.3 | 0.02 | 0.01 | 0.01 | 0.02 |
| **B1 log stochastic volatility** | 3 | 11.0 | **0.66** | **0.14** | **0.20** | 0.18 |
| B2 GARCH | 3 | 31.8 | 0.01 | 0.01 | 0.01 | 0.08 |
| **B3 regime switching** | 4 | 11.1 | **0.70** | **0.14** | **0.51** | 0.16 |
| C1 attention | 4 | 54.1 | 0.01 | 0.01 | 0.01 | 0.03 |
| C2 strategy switching | 4 | 53.7 | 0.01 | 0.01 | 0.01 | 0.03 |
| C3 order-flow persistence | 4 | 54.3 | 0.03 | 0.01 | 0.01 | 0.03 |
| C4 liquidity withdrawal | 4 | 69.7 | 0.01 | 0.01 | 0.01 | 0.01 |

The same test on models without a market:

| Statistical baseline | p, fit window | p, 2022-23 | p, 2024-26 |
|---|---|---|---|
| Random walk, Brownian motion, i.i.d. resampling | 0.01 | 0.01 | 0.01 |
| Stochastic volatility (AR(1)) | 0.27 | 1.00 | 0.02 |
| GARCH(1,1) with t innovations | 0.39 | 0.35 | 0.45 |

## What follows

1. **No endogenous mechanism produced the clustering.** Within the ranges searched, none came near it. This rejects these four simple rules in this model, not the idea that trading creates clustering.
2. **The two variants that pass import it.** B1 and B3 work because the news they are fed already clusters. They describe volatility; they do not explain it.
3. **They are not better than a plain statistical model.** GARCH(1,1) with t innovations passes all three windows too and has no traders. For describing daily returns, the agent-based market adds nothing. Its use is in questions about rules and order books, and daily returns do not test it there.
4. B2 fails although it is also fed clustered news: normal shocks with GARCH variance gave too few extreme days and too little long memory inside the searched range.
5. Remaining misfit of B1: slightly negative autocorrelation (-0.03 against +0.05 observed) and too many extreme days for 2022-23.

## Selection

The rule was committed before the comparison finished (commit `c67ecb4`). B1 and B3 tie on the check windows. The rule gives ties to fewer parameters: **B1**. The rule asked for a combined variant (D) only if an endogenous and an exogenous variant each repaired a different failure. No endogenous variant repaired any, so D was not built.

## Where the clustering sits

Each fitted variant was simulated again (16 paths of 1,088 days) with and without its mechanism. Clustering is the mean autocorrelation of absolute changes at lags 1-5. Script: `research/studies/mechanisms.py`.

| Variant | News | Quotes (midpoint) | Trades (close) | Close, lags 6-20 | Log volume | Close with mechanism off |
|---|---|---|---|---|---|---|
| A baseline | 0.00 | 0.02 | 0.02 | 0.00 | 0.13 | |
| **B1 stochastic volatility** | **0.26** | 0.21 | 0.21 | 0.10 | 0.30 | 0.04 |
| B2 GARCH | 0.15 | 0.09 | 0.09 | 0.00 | 0.19 | 0.03 |
| B3 regime switching | 0.18 | 0.14 | 0.15 | 0.07 | 0.16 | 0.03 |
| C1 attention | 0.00 | 0.04 | 0.04 | 0.00 | 0.18 | 0.03 |
| C2 strategy switching | 0.00 | 0.04 | 0.04 | 0.00 | 0.17 | 0.05 |
| C3 order-flow persistence | 0.00 | 0.03 | 0.03 | 0.00 | 0.12 | 0.02 |
| C4 liquidity withdrawal | 0.00 | 0.03 | 0.03 | 0.01 | 0.11 | 0.03 |

- **In B1 to B3 the clustering is inherited.** The news already has more of it than the prices. Trading dilutes it a little and adds none.
- Without its news process B1 falls back to 0.04. That small remainder comes from trading and is far below the observed 0.21.
- Attention and strategy switching raise the clustering of **trading volume** (0.18 against 0.11, 0.17 against 0.12), not that of returns. C3 and C4 raise neither.
- **Negative autocorrelation of returns is made by the market.** News has none (-0.01); quotes and trades have -0.02 to -0.14. Orders push the price away from value and it comes back.
- Changes in news explain only a fifth to a third of the variance of daily returns.
- Clustering of order imbalance is weak everywhere (at most 0.07). Absolute returns and volume are correlated at about 0.4 in every variant, also the rejected ones, so this statistic does not separate them.

## One index security or ten shares?

The index was represented by one synthetic security. The alternative: ten shares with correlated news and ten times the traders and money. The volatility of each share comes from the data; nothing was fitted again. Compared with an equal-weight index of the ten most traded Vietnamese shares with a complete history, August 2017 to 2021. These were chosen with today's knowledge, so companies that disappeared are missing. 16 paths, mean and 90% range. Script: `research/studies/multi_asset.py`.

| Statistic | Observed | One security | Ten shares, each trader follows one |
|---|---|---|---|
| Daily volatility | 0.015 | 0.013 | 0.010 |
| Autocorrelation, lag 1 | 0.01 | -0.04 [-0.09, 0.04] | **0.17** [0.07, 0.26] |
| Clustering, lags 1-5 | 0.21 | 0.19 | 0.27 |
| Clustering, lags 6-20 | 0.12 | 0.07 | 0.12 |
| Inverse tail index | 0.29 | 0.31 | 0.30 |
| Mean correlation between shares | 0.41 | - | **0.25** [0.20, 0.33] |
| Share of the first factor | 0.49 | - | 0.33 |

**More shares did not make the index better without new calibration.** Clustering at long lags comes closer, volatility and autocorrelation move away. The shares take up common news at different speeds, which leaves them too weakly correlated and gives the index a momentum that the data do not have. When every trader follows all ten shares, this gets worse, and prices stay 7% away from value on average.

So the one-security market remains the tested one. It is a model of an index, not of shares.

