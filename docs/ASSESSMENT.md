# Critical self-assessment, Phase I

Kept as history. Current: [ASSESSMENT_V2.md](ASSESSMENT_V2.md).

Written by the same author as the software, so read it as a claim to check, not as an independent review. Points are given only for things that run and were tested. Date: 2026-12-22, engine 3.0.0.

| Area | Score | Maximum |
|---|---|---|
| Financial and mathematical correctness | 21 | 25 |
| Reproducibility | 13 | 15 |
| Experimental methodology | 12 | 15 |
| Data quality and provenance | 9 | 15 |
| Empirical validation | 4 | 15 |
| Engineering | 8 | 10 |
| User experience | 4 | 5 |
| **Total** | **71** | **100** |

## Why

**Financial and mathematical correctness, 21/25.** Conservation holds exactly in 2,920 study runs. Matching, auctions, settlement, fees, profit and loss, Gini, Theil and risk measures are tested against hand-checked values and random cases (`tests/matching.test.ts`, `tests/accounting.test.ts`). Band and tick rounding reproduce the live limits of 18 of 18 HOSE stocks. Lost: auction priority is unverified; the maker model departs from its source and makers lose money; start-up transient without burn-in in experiments.

**Reproducibility, 13/15.** Every one of the 2,920 study runs was repeated with an equal hash, and one study was rebuilt from its package alone. Lost: one machine, one platform, no outside party.

**Experimental methodology, 12/15.** Confounded designs are refused, seeds are paired, the replication is the unit of inference, corrections and detectable effects are reported, and statistical size and power were tested. Lost: hypotheses are recorded but not registered with a third party; the robustness study came after the result; no global sensitivity analysis over all assumed parameters.

**Data quality and provenance, 9/15.** Import, checks, checksums, attestation and refusal of bad data all work and are tested. A Vietnamese index history can be downloaded; its check found a real inconsistency. Lost: that source is unofficial, its terms are unknown and only the last year was cross-checked; no usable single-stock data; no primary regulation was read; the bundled stock list has no known origin.

**Empirical validation, 4/15.** A sound out-of-sample protocol was run twice, the second time on the VN-Index with a plan committed in advance. The model was rejected both times. On the VN-Index it matched 3 of 6 moments and beat three of five baselines. Points are mostly for the tests, not the outcome.

**Engineering, 8/10.** One engine, 74 + 35 automated tests, an 18-step browser test, crash-safe storage, no known vulnerable dependencies on the date above. Lost: no continuous integration, Linux and Chromium only.

**User experience, 4/5.** Every section works and is covered by the browser test. Lost: no test with real users or a screen reader; the interface is in English only.

## Unresolved critical issues

1. The model is not validated against any market. It was rejected in both attempts and shows almost no volatility clustering.
2. The settlement results are not evidence about Vietnam.
3. Effect sizes depend on the simulated horizon because of the start-up transient.
4. Default behaviour is assumed, and the assumed behaviour dominates the settlement effect.
5. Market makers trade at a loss without reacting to it.
6. Primary regulations were not read.

## What would raise the score most

A mechanism that creates volatility clustering, burn-in in experiments, a licensed Vietnamese stock history with corporate actions and delisted companies, and a new calibration on data not used so far. After that, order-book data for one month and a few securities.
