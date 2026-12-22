# Independent validation, version 2

## Selection rule, written before the comparison finished

Written when only the Phase I baseline had complete results and the first news-volatility variant had a fit but no test. Variants and windows: `research/plans/vnindex-v2.json`.

1. A variant is eligible if its joint p on the fitting window (August 2017 to 2021) is at least 0.05.
2. Among the eligible, the one with the highest *smaller* joint p over the two check windows (2022-2023 and 2024-2026) is selected.
3. Differences below 0.05 count as ties. Ties go to the variant with fewer free parameters, then to the lower confirmed objective.
4. If none is eligible, the variant with the lowest confirmed objective is selected and evaluated all the same. The expected outcome is then a rejection.
5. A combined variant (D) is fitted only if one endogenous variant and one exogenous variant repair *different* failed moments.

## Evaluation

- One model, once per window. Parameters come from the fitting window and are not changed.
- First window: **VN-Index, 16 January 2013 to 23 August 2017**. Second: **S&P 500, 2019 to 21 December 2026** (22 December was cut before opening, because its session was not over), same structure, parameters estimated on 1999-2014 with the same procedure.
- Passed means joint p of at least 0.05. The Phase I model and the five statistical baselines are scored on the same windows.
- The result is reported whatever it is.

## A fault found before any sealed data were opened

The first S&P 500 fit (`sp500-v2`) is **invalid and was withdrawn**. The constant-volatility baseline showed clustering of 0.33 over 16 simulated years, although it has no mechanism for it. The cause was the lot size of 100 shares, taken over from Phase I. When the simulated price rose, most traders could no longer afford a lot. The market froze (58% of days without a price change), the price drifted 66% away from value, and the change between frozen and active periods looked like clustering.

- **Repair:** a lot size of 1 for the S&P 500, as shares there trade in single units. In a check with typical parameters the gap between price and value fell from 21-23% to about 1%.
- **Not affected:** the VN-Index fits. Price and value differ by about 1%, and 3 to 5% of days have no price change (`research/benchmarks/phase2/stationarity.json`).
- **Phase I:** its S&P 500 calibration used the same lot size and 2,000-day paths and may have suffered from the same fault. Its result is a failure either way and is not re-scored.

The corrected plan `sp500-v2-lot1.json` was committed before the first window was opened. Structure, moments, budget, seeds and rule are unchanged.
