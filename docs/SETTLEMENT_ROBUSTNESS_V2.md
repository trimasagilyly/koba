# Settlement effects, second look

**Synthetic market. Nothing here is evidence about Vietnam.** T+0 and T+1 are hypothetical rules.

Every run compares four settlement rules with the same random numbers. The control is T+2 with cash and shares usable from 13:00. The difference is given in percent of the control, with 95% intervals over 40 replications. Unless stated, the market first trades 20 days under the control rule, all arms start from that identical state, and 10 days are observed. Scripts: `research/studies/settlement_robustness2.mts` and `release_time.mts`; numbers in `research/benchmarks/phase2/`.

## 1. The Phase I result was mostly a start-up artefact

| Warm-up before the observed 10 days | Depth, T+0 | Volatility, T+0 |
|---|---|---|
| None (as in Phase I) | **+7.1% ± 1.3** | **-4.9% ± 2.0** |
| 20 days | +0.6% ± 0.3 | -0.7% ± 2.3 |
| 60 days | +0.7% ± 0.4 | -2.1% ± 1.7 |

Phase I reported +7% depth and -5% volatility. The same numbers appear here without a warm-up, and most of the depth effect disappears with one. At the start every trader holds only free cash and shares and the book is empty. While the market moves away from this state, the settlement rule changes how fast orders fill the book. That is a property of the start, not of the rule.

This also answers why Phase I effects shrank with the horizon: the artificial first days were averaged over more and more ordinary ones.

## 2. After the warm-up, effects are small and do not grow with time

| Observed days | Depth | Volatility | Spread | Value traded |
|---|---|---|---|---|
| 10 | +0.6 ± 0.3 | -0.7 ± 2.3 | +0.3 ± 0.9 | -4.9 ± 2.5 |
| 30 | +0.7 ± 0.3 | -2.2 ± 1.5 | +0.9 ± 0.5 | -6.7 ± 2.2 |
| 90 | +1.2 ± 0.2 | -2.8 ± 0.9 | +1.3 ± 0.4 | -6.6 ± 1.3 |

T+0 against the control, percent. Longer windows mainly narrow the intervals. Measuring only after the rule has been in force for 20 or 60 days gives similar values.

## 3. In this model the hour of release matters more than the number of days

T+3 at the open also reduced trading, although it is *slower* than the control. That made no sense if the lag were the cause, so lag and release time were separated. 60 days observed, 40 replications, percent of T+2 at 13:00 (standard error):

| Rule | Depth | Spread | Volatility | Value traded |
|---|---|---|---|---|
| T+1, 13:00 | 0.0 (0.1) | 0.0 (0.1) | -0.5 (0.4) | -0.6 (0.7) |
| T+3, 13:00 | -0.3 (0.1) | -0.2 (0.2) | 0.0 (0.4) | -0.6 (0.6) |
| T+1, open | +0.6 (0.1) | +1.6 (0.2) | -1.2 (0.5) | -5.1 (0.5) |
| T+2, open | +0.6 (0.1) | +1.1 (0.2) | -0.7 (0.4) | -4.1 (0.7) |
| T+3, open | +0.5 (0.1) | +1.6 (0.2) | -0.6 (0.5) | -3.5 (0.5) |
| T+0 | +0.7 (0.1) | +1.2 (0.2) | -2.0 (0.5) | -6.2 (0.7) |

This table was made **after** seeing the odd result, so it is exploratory. A confirmatory experiment with new seeds, 60 replications and a hypothesis written and committed before the run followed (`research/experiments/release-time.json`). Percent of T+2 at 13:00, 95% interval; p-values Holm-corrected over all 16 comparisons:

| Rule | Depth | Spread | Volatility | Value traded |
|---|---|---|---|---|
| T+1, 13:00 | +0.1 [-0.1, 0.3] | +0.3 [0.0, 0.6] | +0.3 [-0.6, 1.2] | 0.0 [-1.1, 1.2] |
| T+2, open | **+0.7** [0.5, 0.8] | **+1.1** [0.8, 1.3] | -0.3 [-1.1, 0.6] | **-3.3** [-4.3, -2.2] |
| T+1, open | **+0.9** [0.8, 1.1] | **+1.5** [1.3, 1.8] | **-1.6** [-2.5, -0.8] | **-5.2** [-6.5, -3.9] |
| T+0 | **+0.9** [0.8, 1.1] | **+1.3** [1.0, 1.6] | **-2.8** [-3.6, -2.0] | **-6.4** [-7.5, -5.3] |

Bold: corrected p below 0.05.

- **Confirmed:** with release at 13:00, one day less changes nothing detectable; the depth effect is inside the stated 0.5%.
- **Confirmed in part:** moving the T+2 release to the open gives 74% of the depth effect of T+1 at the open, 70% of the spread effect and 64% of the effect on value traded. Most of it, not "about as much" as the exploratory table suggested.
- Volatility behaves differently: the hour alone does not move it, a shorter lag with release at the open does.

A release in the middle of the day goes with more trading in it. Why was not studied. It may depend on how the simulated traders time their orders, which is assumed. Complete package: `research/benchmarks/phase2/release-time-006b149d49bc.zip`.

## 4. Across model families, populations and liquidity

Effect of T+0 after 20 days of warm-up, 10 days observed, percent:

| Variant | Depth | Volatility | Value traded |
|---|---|---|---|
| Reference | +0.6 ± 0.3 | -0.7 ± 2.3 | -4.9 ± 2.5 |
| News with stochastic volatility | +0.5 ± 0.4 | -2.5 ± 2.3 | -6.8 ± 3.0 |
| Attention | +0.7 ± 0.5 | -2.5 ± 2.2 | -7.2 ± 2.8 |
| Strategy switching | +0.9 ± 0.5 | -1.7 ± 2.3 | -3.2 ± 3.9 |
| Makers react to risk | +2.8 ± 3.4 | -2.9 ± 2.3 | -1.5 ± 1.2 |
| Makers pay the exchange fee only | +0.6 ± 0.3 | -3.5 ± 2.0 | -7.5 ± 2.6 |
| Stochastic volatility and reacting makers | +0.9 ± 2.0 | -3.2 ± 3.1 | -3.3 ± 1.2 |
| Half the makers | +0.6 ± 0.4 | -2.8 ± 1.7 | -4.9 ± 3.4 |
| No makers | +1.2 ± 0.8 | -3.2 ± 2.3 | -2.3 ± 1.4 |
| Twice the trend followers | +0.5 ± 0.4 | -2.9 ± 2.1 | -6.4 ± 2.5 |
| All nine trader types | +1.2 ± 0.7 | -1.5 ± 1.9 | -4.9 ± 2.1 |
| Noise traders half as active | +1.0 ± 0.4 | -3.1 ± 2.1 | -8.2 ± 3.4 |
| Noise traders twice as active | +0.4 ± 0.2 | -1.2 ± 2.2 | -1.2 ± 1.2 |

Intervals are not corrected for the number of comparisons; read them together, not one by one.

| Outcome | What holds everywhere | Range of estimates |
|---|---|---|
| Depth | never negative, never large | +0.4% to +2.8% |
| Volatility | never positive, often not distinguishable from zero | -0.4% to -3.5% |
| Value traded | never positive | -1.2% to -8.2% |
| Spread | **no stable sign** | -2.5% to +1.8% |
| Gini | **no stable sign**, always below 0.0001 | |

## 5. Across markets fitted to the VN-Index

Six parameter sets were drawn from the uncertainty of each of three fitted variants: 18 markets, 20 days of warm-up, 60 days observed, 40 replications each. These markets have one index security and 150 traders instead of three securities and 500. Mean over six markets, with the lowest and highest in brackets, percent against T+2 at 13:00:

| Outcome | Rule | Stochastic volatility (selected) | Regime switching | Strategy switching (rejected by the data) |
|---|---|---|---|---|
| Volatility | T+1 open | -10.4 [-15.9, -8.0] | -8.5 [-16.9, -1.7] | -11.0 [-17.1, -3.1] |
| | T+0 | **-13.8** [-16.5, -11.7] | **-13.0** [-16.2, -8.5] | **-15.9** [-23.3, -1.7] |
| Depth | T+1 open | +2.7 [1.9, 4.5] | +2.4 [2.0, 3.4] | +1.3 [-0.1, 2.4] |
| | T+0 | +2.5 [1.3, 3.7] | +2.2 [1.6, 2.9] | +1.6 [-0.1, 2.7] |
| Value traded | T+1 open | -3.2 [-4.4, -1.6] | -4.1 [-4.4, -3.7] | -2.1 [-4.7, -0.9] |
| | T+0 | -2.7 [-4.6, -0.6] | -3.9 [-4.7, -2.6] | -1.8 [-4.1, -0.2] |
| Spread | T+0 | -3.6 [-6.4, -0.5] | +0.2 [-6.8, 4.2] | +0.3 [-3.6, 3.0] |

Simulation error (one standard error) for a single market: volatility about 4 to 6, depth 0.7 to 1.1, value 1.1 to 1.6, spread 4.

**The volatility effect is several times larger here than in the reference market** (-1% to -4%). Its direction is the same in all 18 markets under T+0; its size is not transferable. The fitted markets are smaller and more volatile, but which of these differences is responsible was not isolated. The choice of news process hardly matters: the two variants the data accept give similar answers.

## Conclusion

1. Withdrawn: "T+0 gives about 7% more depth", also as a statement about the model.
2. **Directions that hold in this model** once it is running: under T+0 volatility is lower or unchanged, depth slightly higher or unchanged, value traded lower or unchanged.
3. **Sizes that do not hold.** The volatility effect ranges from about 0% to -23%, depending on which simulated market is used. No single number should be quoted.
4. **No finding:** quoted spread and wealth inequality have no stable sign.
5. The hour of release explains a good part of the difference between rules. A study of real reforms should separate it from the number of days. The Vietnamese reform of August 2022 changed the hour, not the day ([PRIMARY_RULES_VERIFICATION.md](PRIMARY_RULES_VERIFICATION.md)). The model does not say what happened there.
