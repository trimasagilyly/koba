# Critical self-assessment, Phase II

Written by the author of the software, so treat it as a claim to check. The same 100-point scale as in Phase I. Points only for things that run and were tested. A failed validation earns no points for the model, only for having tested it properly. Date: 2026-12-22.

| Area | Phase I | Phase II | Maximum |
|---|---|---|---|
| Financial and mathematical correctness | 21 | 22 | 25 |
| Reproducibility | 13 | 14 | 15 |
| Experimental methodology | 12 | 14 | 15 |
| Data quality and provenance | 9 | 11 | 15 |
| Empirical validation | 4 | 5 | 15 |
| Engineering | 8 | 9 | 10 |
| User experience | 4 | 4 | 5 |
| **Total** | **71** | **79** | **100** |

## Why

**Correctness, 22.** Gained: the result of market makers is decomposed exactly to the last dong; warm-up and shared starting states are bit-exact; auction priority was checked against a legal text. Lost: a market can freeze when prices rise far above what traders can pay for one lot, found only in long runs; default makers still lose money; auction prices may differ from the official calculation.

**Reproducibility, 14.** Gained: identical digests on Linux and Windows after every push; a 300-run study rebuilt from its package alone; Phase I calibrations repeated with identical numbers. Lost: no outside person has repeated anything.

**Methodology, 14.** Gained: a test whose error rate was measured (3 to 8% for a nominal 5%, after 18 to 39% in Phase I); fresh seeds for the final choice; the selection rule and one confirmatory experiment committed before their results; sealed data enforced by software. Lost: parameter intervals cover the truth in 64% of cases instead of 90%; the test separates similar processes weakly; nothing was registered with a third party.

**Data and provenance, 11.** Gained: six legal texts read and quoted, unverified rules marked; the stock list of unknown origin replaced by an invented one; a feasibility study of real sources. Lost: market data remain unofficial; no licensed share history and no order book; the old stock list is still in `main` and in the public Git history. (An early check file was removed from the history on 23 December 2026.)

**Empirical validation, 5.** One point for two protocols frozen beforehand and two single openings of untouched data. **The model failed on the VN-Index** (0.010) **and passed narrowly on the S&P 500** (0.125, required 0.05), where the baselines failed. No point is taken for the pass: it is one of two, the margin is thin, and the lag-1 autocorrelation is wrong. Clustering is reproduced only because clustered news is fed in. Nothing beyond daily index returns was tested.

**Engineering, 9.** Gained: automatic tests on two systems including the browser test, a Windows launcher, checked backup and restore. An intermittent Windows failure (1 of 24 runs) was traced to reading files while they are replaced, and fixed. Lost: never tried on a home computer or on macOS.

**User experience, 4.** Gained: a status panel that says what may be concluded, a warm-up by default with a warning when it is off. No further point: still no test with real users or a screen reader, and English only.

## Critical issues still open

1. The model is not validated against any market.
2. It does not explain volatility clustering.
3. Settlement effects have no transferable size and are not evidence about Vietnam.
4. Behavioural parameters cannot be learned from daily returns.
5. The effect of the 2022 reform could not be measured.

## What would raise the score most

Order-book or trade data for a few shares and one month. They would identify behaviour, test spreads and depth, and make the design for the 2022 reform possible. More work on daily returns would add little: six moments of one index are nearly exhausted as evidence, and only one untouched window is left.
