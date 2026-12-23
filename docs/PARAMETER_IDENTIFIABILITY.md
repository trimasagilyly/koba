# What the data can and cannot tell about the parameters

Six moments of daily index returns. Results in `research/benchmarks/phase2/`: `identifiability.json`, `recovery.json`, `parameter_sets.json`; scripts of the same names in `research/studies/`.

## 1. Which parameters move the moments

Share of the variation of a moment across the search box that one parameter explains alone. Only values of at least 0.05 are listed.

| Variant | Parameter | What it moves | Learned from daily returns? |
|---|---|---|---|
| all | Size of news | volatility 0.49 to 0.98; also kurtosis and autocorrelation | **yes** |
| A | Jumps per day | volatility 0.23, tails 0.08 | ends near its lower limit |
| B1 | Spread of the variance | clustering 0.43, tail index 0.47, kurtosis 0.27 | **roughly** |
| B1 | Persistence of the variance | clustering at lags 1-5 0.09, lags 6-20 0.28 | **roughly** |
| B2 | GARCH reaction, persistence | clustering 0.08, below 0.05 | no |
| B3 | Regime persistence | clustering 0.17 and 0.43 | roughly |
| B3 | Share of turbulent days | tail index 0.09 | trades off against the regime contrast (correlation -0.68) |
| A, C2 | Order size of trend followers | nothing | **no** |
| C1 | Attention strength, half-life | nothing | **no** |
| C2 | Herding, reaction to mispricing | herding: autocorrelation 0.08 | **no** |
| C3 | Imbalance size, persistence | clustering at lags 6-20 0.12; nothing | no |
| C4 | Loss limit, spread reaction | nothing | **no** |

These are main effects. A parameter without one can still act together with others.

**Daily index returns identify the news process, not the behaviour of traders.** A fitted value for herding or for order size is not an estimate of real behaviour.

## 2. Can known parameters be recovered?

Data were simulated from known parameters on the real engine and then fitted like market data (1,088 days, reduced search budget).

| Variant | Parameter | Truth | Mean estimate (standard deviation) | True value inside the 90% interval |
|---|---|---|---|---|
| B1, 12 datasets | Size of news | 0.0134 | 0.015 (0.003) | **6 of 12** |
| B1 | Spread of the variance | 1.20 | 1.23 (0.22) | 10 of 12 |
| B1 | Persistence | 0.935 | 0.930 (0.026) | **7 of 12** |
| C2, 2 datasets | Size of news | 0.0119 | 0.012 | 2 of 2 |
| C2 | Order size of trend followers | 0.100 | 0.065 | 0 of 2 |
| C2 | Herding | 1.30 | 2.18 | 1 of 2 |
| C2 | Reaction to mispricing | 1.50 | 0.95 | 2 of 2 |

- The estimates of B1 are close on average, so the procedure points to the right region.
- **The 90% intervals are too narrow.** They cover the truth in 23 of 36 cases (64%). The likely reason: the moments' uncertainty is estimated from one path with blocks of 60 days, which misses slow swings of volatility. Read every parameter interval in this project as a lower limit of the real uncertainty.
- Two datasets for C2 only illustrate the size of the errors.
- Narrow parameter intervals make the predictive test slightly stricter than intended, not more lenient.

## 3. Different parameters, same fit

| Variant | Design points within 4 units of the best objective | How far they spread |
|---|---|---|
| B1 | 13 | 22% to 36% of the search range per parameter |
| B3 | 3 | share of turbulent days and contrast compensate each other |
| C1 | 11 | 88% of the range of the half-life, 66% of noise activity, 35% of attention strength |
| C2 | 6 | 57% to 58% of the range of order size and reaction to mispricing, 34% of herding |

B1 and B3 are different processes with nearly the same objective (11.0 and 11.1) and the same check p. Daily data cannot separate them.

## 4. Consequence for the settlement results

Settlement effects were computed in 18 markets drawn from these uncertain fits, not at one best point. The direction of the volatility effect survives, its size does not: -2% to -23% ([SETTLEMENT_ROBUSTNESS_V2.md](SETTLEMENT_ROBUSTNESS_V2.md), section 5).

Order-book data could identify the behavioural parameters: spreads, depth, order arrival and price response are directly shaped by them. None could be used here ([DATA_SOURCE_FEASIBILITY.md](DATA_SOURCE_FEASIBILITY.md)).
