# Known limitations

## Critical: read before citing any result

1. **Not validated against any market.** The model selected in Phase II was rejected on VN-Index data it had never seen (joint p 0.01). On unseen S&P 500 data it was not rejected, by a thin margin (0.125, or about 0.08 without partly frozen paths; required 0.05). One pass out of two is not validation. Both Phase I calibrations failed. Details: [INDEPENDENT_VALIDATION_V2.md](INDEPENDENT_VALIDATION_V2.md).
2. **Clustered volatility is imported.** The model shows it because the news it receives already has it. No mechanism of trading tried here produced it.
3. **The settlement results are not about Vietnam.** They come from invented securities and assumed or weakly identified parameters. T+0 and T+1 are hypothetical.
4. **Sizes of settlement effects do not transfer.** Under T+0 volatility changes by about 0% to -23%, depending on the simulated market. The Phase I figure "7% more depth" was mostly a start-up artefact and is withdrawn.
5. **Behaviour cannot be learned from daily returns.** Herding, attention, order sizes and loss limits hardly move the six moments. Their fitted values are not estimates.
6. **Parameter intervals are too narrow.** They held the true value in 64% of recovery cases instead of 90%.

## Model

- Market makers lose money by default because prices keep moving against their positions. If they protect themselves the losses stop, depth falls by three quarters and volatility doubles. Which is closer to reality is unknown.
- **Lag-1 autocorrelation of the S&P 500 since 2019 (-0.155) is not reproduced.**
- **Prices far from the start can freeze the market.** Orders are whole lots. When a price rises until many traders cannot afford one, trading stops and price and value separate. This happened in 16-year simulations and looked like clustering. Check long runs with `research/studies/stationarity.py`.
- Experiments have no warm-up unless one is set. Set one: early days are not representative.
- Volatility does not rise after falling prices, as it does in real data.
- One-minute steps. No latency, queue strategy or high-frequency trading.
- Fundamental value is exogenous. Trading never feeds back into it.
- One asset class. No derivatives, foreign investors, news text, credit or forced liquidation. Settlement never fails.
- The tested model has one index security. Ten shares were tried without new calibration and fitted worse.

## Rules

- Six legal texts were read in a commercial transcription, not in the official gazette. The settlement rule in force since May 2025 and several start dates are unverified. See [PRIMARY_RULES_VERIFICATION.md](PRIMARY_RULES_VERIFICATION.md).

## Data

- All market data are unofficial or for personal use, and none are in the repository. Someone else must download them again and may receive slightly different values.
- No order-book data, no licensed Vietnamese share history, no delisted companies.
- The checks find suspicious records; they cannot prove that a dataset is right.
- The old stock list of unknown origin was removed from all branches and their history. GitHub still keeps the old commits and three closed pull requests until its support team deletes them.

## Statistics

- Six moments distinguish weakly between similar processes: the joint test confuses two clustered-volatility models about three times out of four. "Not rejected" does not mean correct.
- The final VN-Index window lies before the fitting years. It is independent, not a forecast.
- The strongest settlement result, that the hour of release matters more than the number of days, was found by chance. It was then confirmed with new seeds in the same model, not in data.

## Software

- Local, single-user. No accounts, no encryption. Do not expose it to a network.
- Tested automatically on Ubuntu and Windows Server with Chromium. Not tested on a home Windows computer, macOS, Firefox, Safari or with a screen reader.
