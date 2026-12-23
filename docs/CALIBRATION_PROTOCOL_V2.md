# Calibration protocol, version 2

Code: `research/polisim_research/calibrate2.py`, `abm.py`, `registry.py`. Version 1 (`calibrate.py`, [CALIBRATION_METHODOLOGY.md](CALIBRATION_METHODOLOGY.md)) and its two failed results are unchanged.

## What was wrong with version 1

| Problem | Evidence | Now |
|---|---|---|
| The joint test rejected correct models | on synthetic data from a *true* model it rejected 18% to 39% of the time instead of 5% | tests with a simulated reference |
| Correlated moments treated as independent | the six moments are strongly correlated (kurtosis with tail index, short with long lags) | full covariance from a block bootstrap |
| Candidates compared on few seeds | the best of many noisy scores is partly luck | paired seeds, race, confirmation on new seeds |
| Start of each run not at rest | trading begins with an empty book | 250 days of warm-up |
| "Independent test" decided by workspace history | renaming a dataset was enough | registry by market, dates and content |

**The version 1 rejections stand.** They are not re-scored as passes. Under version 2 the unchanged Phase I model is rejected again, on the same data (see [VOLATILITY_MECHANISMS.md](VOLATILITY_MECHANISMS.md)).

## Moments

The same six as in version 1: standard deviation, log excess kurtosis, inverse tail index, first autocorrelation of returns, mean autocorrelation of absolute returns at lags 1-5 and 6-20. Three more are reported and **never fitted**: skewness, clustering at lags 21-60, and the link between returns and later volatility.

## Objective

`J = (m_sim - m_obs)' W (m_sim - m_obs) - trace(W S) / R`

- `W` is the inverse of the covariance of the observed moments. It comes from 1,000 circular block-bootstrap samples with blocks of 60 days, longer than the longest lag used.
- Correlations are shrunk by 10% towards zero, so that the inverse is stable. Variances are untouched. The condition number before and after is stored with each fit.
- The last term removes the upward bias from using only `R` simulated paths (`S` is the covariance between them).

## Search

1. **Design.** 64 Sobol points in the box, two seeds each.
2. **Refinement.** Twice 32 points around the best part.
3. **Race.** The best 32 continue with 4, 8, then 16 seeds. All candidates share seeds (common random numbers). A candidate is dropped when it is worse than the leader by more than the paired error allows (t quantile, jackknife over seeds).
4. **Stop** when one candidate is left, when the leading objectives are known to 0.5, or when the budget of 700 runs is used. The reason is stored.
5. **Confirmation.** At most five candidates meet 16 **new** seeds, and only these decide. A bootstrap over seeds gives the probability that each is the best.

Every run is cached by engine code, configuration and seed, so a calibration can be interrupted and repeated without other results.

**Parameter uncertainty.** Every evaluated point gets the weight `exp(-J/2)`, divided by how densely the design sampled that region. This is a quasi-posterior: it treats the objective as a Gaussian likelihood of the moments and the box as a flat prior. The 90% intervals and all predictive tests use it. A parameter counts as *constrained* only if its interval is narrower than half the box and the estimate is not at a limit.

## Tests

For each model 200 paths of the length of the data are simulated, each with parameters drawn from the quasi-posterior.

| Test | Question | Reference |
|---|---|---|
| Predictive | Could the observed moments be one more path of this model? | every simulated path is scored against the others exactly as the data are |
| Data covariance | Is the average path closer to the data than the data's own uncertainty explains? | every simulated path plays the role of the data, with its own bootstrap covariance |

The first is valid for any distribution, but forgives erratic models: a model that can produce anything contains everything. The second is stricter there. **Joint p = twice the smaller of the two, at most 1.** Rejected below 0.05.

### Do the tests keep their promise?

Synthetic data, 200 datasets per row, `research/studies/test_size.py`. The first three rows should show about 0.05; the Monte Carlo error is 0.015.

| Days | Model tested | True process | Version 1 | Joint, version 2 |
|---|---|---|---|---|
| 739 | stochastic volatility | the same | 0.34 | 0.04 |
| 739 | GARCH(1,1)-t | the same | 0.39 | 0.03 |
| 739 | independent t(4) | the same | 0.18 | 0.05 |
| 1144 | stochastic volatility | the same | 0.32 | 0.08 |
| 1144 | GARCH(1,1)-t | the same | 0.39 | 0.06 |
| 1144 | independent t(4) | the same | 0.23 | 0.04 |
| 739 | stochastic volatility | independent t(4) | 1.00 | 1.00 |
| 739 | independent t(4) | stochastic volatility | 1.00 | 1.00 |
| 739 | independent normal | GARCH(1,1)-t | 1.00 | 1.00 |
| 739 | stochastic volatility | GARCH(1,1)-t | 0.74 | **0.24** |
| 1144 | stochastic volatility | GARCH(1,1)-t | 0.78 | **0.29** |

**Two consequences.** The threshold was not loosened to help a model: it now rejects true models as often as it says. And the test is weak against close relatives: it confuses two clustered-volatility processes three times out of four. **Not rejected therefore means "not distinguishable with six daily moments", never "correct".** The parameters here were known; with fitted parameters the test is, if anything, more lenient.

## Data windows

`research/registry/` holds the families of series, the sealed windows and a chained ledger of every use.

- Independence is judged by **market and dates**. One day of overlap with any earlier use, also by a sister index of the same market, makes a window dependent. A new name, a rerun or shifted dates change nothing.
- A series is also recognised by **content**. The registry keeps one hexadecimal digit per day of a hash of the return, enough to recognise a series over weeks and too little to recover the data.
- Sealed data cannot be imported or loaded. `evaluate` opens a window once, only for a protocol that is committed, frozen in the ledger, and whose listed files are unchanged.
- Changing or removing a ledger entry breaks the chain.

It cannot stop somebody who reads raw files with another program. It makes that visible only if they work through this repository.

```bash
node cli/polisim.ts registry
```

```bash
node cli/polisim.ts registry --check VNINDEX 2024-01-01 2024-12-31
```

**Spent:** S&P 500 2015-2018 and VN-Index 2024-2026 (Phase I tests), VN-Index 2013-2017 and S&P 500 2019 to 21 December 2026 (Phase II tests). All are development data now. **Still sealed:** VN-Index 2000-2012.

## Known weaknesses

- 10% shrinkage, 60-day blocks and the search budget are choices, not results.
- The quasi-posterior rests on a few hundred noisy evaluations.
- Weights assume the moments are roughly Gaussian; kurtosis and tail index are not.
- Six moments of one daily series cannot identify behaviour ([PARAMETER_IDENTIFIABILITY.md](PARAMETER_IDENTIFIABILITY.md)).
