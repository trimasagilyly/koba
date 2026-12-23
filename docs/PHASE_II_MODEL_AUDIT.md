# Phase II model audit

What failed in Phase I, whether it could be reproduced, and why it happened. Starting point: commit `f567225b8578e5b7c122c07819275a12057f597b`. Phase I results are unchanged in `research/benchmarks/` and in [CALIBRATION_METHODOLOGY.md](CALIBRATION_METHODOLOGY.md).

## Reproduced before any repair

Both Phase I calibrations were run again from a clean copy of the starting commit. Every number was identical.

| Failure | Phase I value | Reproduced |
|---|---|---|
| VN-Index, held-out moments matched | 3 of 6 | yes |
| S&P 500, held-out moments matched | 1 of 6 | yes |
| VN-Index clustering, lags 1-5, observed / simulated | 0.172 / 0.031 | yes |
| Makers' trading loss in ten days | about 59 bps | yes |
| Settlement effect shrinks with the horizon | depth +437 to +181 m VND | yes |

## Diagnosis

| Symptom | Cause found | Evidence | Repair |
|---|---|---|---|
| No volatility clustering | News had constant variance, and nobody's behaviour depended on past volatility. There was no memory longer than a day in the model | Engine code; clustering stays near zero for every parameter tried | Seven competing mechanisms, off by default ([VOLATILITY_MECHANISMS.md](VOLATILITY_MECHANISMS.md)) |
| Returns reverse from day to day | Trades push the close away from value, and the push fades the next day. News itself has no autocorrelation | Autocorrelation is measured separately for news, midpoints and trades | Reported per variant |
| Settlement effect shrinks with the horizon | **Start-up artefact.** All runs began with an empty order book and cash and shares fully free. Rules that block assets change how fast this artificial state disappears | With a 20-day warm-up the ten-day depth effect of T+0 falls from +7.1% to +0.6% ([SETTLEMENT_ROBUSTNESS_V2.md](SETTLEMENT_ROBUSTNESS_V2.md)) | Warm-up, and forking all arms from one common state |
| Makers lose steadily | Slow adverse selection: the price keeps moving against their positions for hours. Not fees, as first thought | Exact decomposition of the result ([MARKET_MAKER_ECONOMICS.md](MARKET_MAKER_ECONOMICS.md)) | Optional reactions; no profit is guaranteed |
| Six daily moments, four parameters, weak identification | Several parameters move the same moments | Recovery and profile studies ([PARAMETER_IDENTIFIABILITY.md](PARAMETER_IDENTIFIABILITY.md)) | Fewer parameters, uncertainty carried into results |
| Index represented by one security | A design choice of Phase I | [VOLATILITY_MECHANISMS.md](VOLATILITY_MECHANISMS.md), last section | Ten-share comparison |

## Faults found in the Phase I method

1. **The chi-square test rejected true models too often**: 18 to 39% of the time instead of 5%. It ignored that moments are correlated and samples short. Phase I's rejections stand, because the model also fails the corrected test, but the published p-values were too small.
2. **Winner's curse.** The best of many noisy candidates was reported with the noise that made it best. With fresh seeds the baseline's objective rises from 51.6 to 61.3.
3. **The "held-out" label was not enforced by software.** It is now ([CALIBRATION_PROTOCOL_V2.md](CALIBRATION_PROTOCOL_V2.md)).
4. **The headline settlement result was mostly the start-up artefact above.** "T+0 gives about 7% more depth" should no longer be cited, not even as a statement about the model.

## Faults made and corrected during Phase II

- All candidates of a search batch received the last candidate's volatility settings, because configurations shared an object. Found because implausible fits did not improve; the affected fit was deleted before use, and a test now covers it.
- The GARCH search range left out realistic values. It was changed to news weight and total persistence before any result of that variant was seen.
- The first version of the fingerprints that guard sealed data was precise enough to work the data back out. It was shortened to one character per date. The old version was removed from the history of this branch on 23 December 2026 ([REWRITTEN_COMMITS.md](REWRITTEN_COMMITS.md)).
- One commit was pushed with a failing test (`6c893c1`), corrected in the next.
