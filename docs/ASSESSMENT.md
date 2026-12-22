# Critical self-assessment

Written by the same author as the software, so read it as a claim to check, not as an independent review. Points are given only for things that run and were tested. Date: 2026-12-22, engine 3.0.0.

| Area | Score | Maximum |
|---|---|---|
| Financial and mathematical correctness | 20 | 25 |
| Reproducibility | 13 | 15 |
| Experimental methodology | 12 | 15 |
| Data quality and provenance | 8 | 15 |
| Empirical validation | 3 | 15 |
| Engineering | 8 | 10 |
| User experience | 4 | 5 |
| **Total** | **68** | **100** |

## Why

**Financial and mathematical correctness, 20/25.** Conservation holds exactly in 2,920 study runs. Matching, auctions, settlement, fees, profit and loss, Gini, Theil and risk measures are tested against hand-checked values and random cases (`tests/matching.test.ts`, `tests/accounting.test.ts`). Lost: tick schedule and auction priority are unverified; the maker model departs from its source and makers lose money; start-up transient without a burn-in option.

**Reproducibility, 13/15.** Every one of the 2,920 study runs was repeated with an equal hash, and one study was rebuilt from its package alone. Lost: one machine, one platform, no outside party.

**Experimental methodology, 12/15.** Confounded designs are refused, seeds are paired, the replication is the unit of inference, corrections and detectable effects are reported, and statistical size and power were tested. Lost: hypotheses are recorded but not registered with a third party; the robustness study came after the result; no global sensitivity analysis over all assumed parameters.

**Data quality and provenance, 8/15.** Import, checks, checksums, attestation and refusal of bad data all work and are tested. Lost: there is no usable Vietnamese dataset, rules rest on secondary sources, and the bundled stock list has no known origin.

**Empirical validation, 3/15.** A sound out-of-sample protocol exists and was run once. The model failed it. Points are for the honest test, not for the outcome.

**Engineering, 8/10.** One engine, 74 + 32 automated tests, an 18-step browser test, crash-safe storage, no known vulnerable dependencies on the date above. Lost: no continuous integration, Linux and Chromium only.

**User experience, 4/5.** Every section works and is covered by the browser test. Lost: no test with real users or a screen reader; the interface is in English only.

## Unresolved critical issues

1. The model is not validated against any market and failed the one attempt.
2. Nothing here is evidence about Vietnam.
3. Effect sizes depend on the simulated horizon because of the start-up transient.
4. Default behaviour is assumed, and the assumed behaviour dominates the settlement effect.
5. Market makers trade at a loss without reacting to it.
6. Primary regulations were not read.

## What would raise the score most

A licensed Vietnamese daily history with corporate actions and delisted companies, a burn-in period with time-varying volatility, and a second calibration on a new test window. After that, order-book data for one month and a few securities.
