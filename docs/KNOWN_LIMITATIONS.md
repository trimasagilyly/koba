# Known limitations

## Critical: read before citing any result

1. **Not validated against any market.** Two calibrations were run and both were rejected on held-out data: VN-Index (3 of 6 moments matched, third of six models) and S&P 500 (1 of 6, last). The model hardly reproduces volatility clustering. See [CALIBRATION_METHODOLOGY.md](CALIBRATION_METHODOLOGY.md).
2. **The settlement results are not about Vietnam.** They use synthetic securities and assumed parameters. The only Vietnamese evidence is the failed VN-Index calibration. The bundled stock list has no date and fails four checks, so the software refuses to build a market from it.
3. **Default parameters are assumptions.** Wealth shares, activity rates, order sizes and thresholds were not estimated.
4. **The model starts from an artificial state.** Simulations and experiments have no burn-in (only calibration has). Volatility is higher early in a run. In the robustness study the effects of T+0 on spread, volatility and depth more than halve between a 10-day and a 30-day horizon, so effect sizes depend on the horizon.
5. **Traders do not adapt.** A real rule change would alter who trades and how. The behavioural study shows that such assumptions matter far more than the settlement rule.
6. **Market makers lose money** (about 59 basis points of wealth in ten days in the baseline). Real makers would withdraw or widen their quotes. Results on liquidity supply should be read with this in mind.

## Model

- One-minute steps by default. No latency, queue strategy or high-frequency trading.
- Fundamental value is exogenous with constant volatility. Trading never feeds back into it.
- One asset class. No derivatives, foreign investors, news text, credit or forced liquidation.
- Settlement is netted at a clearing house that never fails.
- Shorts and leverage were tested for accounting, not studied.

## Rules

- No primary regulation was read. Band, lot and tick sizes agree with live limits of 18 HOSE stocks on one day. Auction order priority is unverified. See [MARKET_RULES.md](MARKET_RULES.md).

## Data

- The only built-in Vietnamese source is an undocumented broker chart service. Its terms are unverified, it may stop at any time, and most of its history was not cross-checked. A dataset downloaded on another day has another identifier.
- The checks find suspicious records; they cannot prove that a dataset is right. Attesting a dataset records who vouched for it and why, nothing more.
- Whether prices are adjusted for corporate actions is only what the importer states.

## Statistics

- The calibration distance ignores correlation between moments.
- The interaction study is a fraction (16 of 128 combinations): interactions of the treatment with single factors may be mixed with higher-order terms.
- The robustness study was designed after seeing the main result. It is exploratory.

## Software

- Local, single-user. No accounts, no encryption. Do not expose it to a network.
- Tested on Linux with Node 22 and Chromium only. Windows, macOS, Firefox and Safari are untested.
- Accessibility was built in (keyboard, labels, tables behind charts) but not tested with a screen reader.
- No continuous-integration service is configured. Run the tests by hand.
