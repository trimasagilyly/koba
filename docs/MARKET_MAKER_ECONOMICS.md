# Market-maker economics

Synthetic market (`vn-baseline`: 20 makers among 500 traders, three invented securities). 20 days of warm-up, 20 days observed, 40 paired replications. Study: `research/studies/maker_economics.mts`, numbers: `research/benchmarks/phase2/maker_economics.json`. **Nothing here is estimated from real market makers.**

## The question

In Phase I market makers lost about 59 basis points of their wealth in ten days, did not react, and still kept quoting. Why, and what depends on it?

## Exact decomposition

For every trade of a maker, with side s = +1 for a purchase and -1 for a sale, quantity q, price p, and midpoint M:

| Part | Definition | Meaning |
|---|---|---|
| Spread capture | s q (M at the trade - p) | reward for quoting |
| Adverse selection | s q (M five minutes later - M at the trade) | quick move against the maker |
| Inventory result | s q (final price - M five minutes later) | slower move against, or for, what it holds |
| Fees and tax | paid by the maker | |

The first three minus the fourth equal the trading result **exactly**, to the last dong. A test checks this. *Trading result* excludes the change in value of what the maker owned at the start. The engine also reports execution imbalance (bought minus sold, relative to the total), the mean deviation from the starting inventory, and the daily volatility of the result. Opportunity cost is not a cash flow and is not in the sum: a maker that stays in its starting portfolio has a trading result of zero, so that is the natural comparison.

## Result

Basis points of the makers' wealth over 20 days, mean (standard error).

| Variant | Total | Spread | Adverse, 5 min | Inventory | Fees | Quoted spread (bps) | Depth (m VND) | Daily volatility |
|---|---|---|---|---|---|---|---|---|
| **Phase I** | **-139 (9)** | 38 | -21 | **-128** | 28 | 44.5 | 5,250 | 1.6% |
| Exchange fee only (3 bps, no tax) | -112 (6) | 38 | -20 | -125 | 4 | 44.7 | 5,284 | 1.6% |
| Position limit of one quote | -136 (8) | 38 | -20 | -126 | 28 | 44.7 | 5,194 | 1.6% |
| Pause five days after a 0.5% loss | -106 (4) | 35 | -19 | -97 | 25 | 45.9 | 3,951 | 1.8% |
| Premium for observed adverse selection | -25 (3) | 22 | -11 | -25 | 11 | 52.5 | 2,758 | 2.3% |
| Wider quotes when volatility rises | +5 (1) | 4 | 0 | 2 | 1 | 55.1 | 1,343 | 3.5% |
| All reactions | +4 (1) | 3 | 1 | 1 | 1 | 55.3 | 905 | 3.6% |
| Leave for good after losing 0.5% | -21 (9) | 5 | -3 | -19 | 4 | 53.7 | 1,042 | 3.4% |
| No market makers | | | | | | 54.3 | 464 | 3.6% |

## Reading

1. **Fees are not the cause.** The working hypothesis was that retail-level fees and tax explain the loss. With only the exchange fee the loss falls by a fifth and stays large.
2. **The loss is slow adverse selection.** Within five minutes the makers lose half of what they earn from the spread. Most of the damage comes later: they stand on the other side of traders who know the fundamental value, and the price keeps moving that way for hours. Their quote rule lowers prices when they hold too much, but by far too little for such informed flow.
3. **Position limits do not help here**, because the inventory rarely exceeds one quote. The loss comes from many small positions, not from a few large ones.
4. **Makers that protect themselves stop losing, and the market gets worse.** Depth falls by three quarters, volatility doubles. The calm, deep market of Phase I was paid for by makers who gave money away.
5. **The market works without makers**: two-sided quotes exist more than 99% of the time, because noise and fundamental traders also post limit orders. It is ten times thinner.
6. The reactive makers' small gain is not a design target. No variant guarantees a profit, and none was tuned to reach one.

## Reactions that can be switched on

`maker` in the configuration; all zero reproduces Phase I exactly.

| Setting | Rule |
|---|---|
| `volatilityWidening` w | half-spread multiplied by (current / baseline volatility)^w, never below 1 |
| `adverseSelectionWeight` k | adds k times the average adverse move after own fills, in ticks |
| `inventoryLimit` n | no further quote on the side that would increase a position beyond n quotes |
| `lossLimit`, `lossHalfLifeDays`, `pauseDays` | no quotes for some days once the decayed trading loss exceeds the limit; then quoting resumes |
| `minCapital` | leaves for good below this share of the starting wealth |
| `rules.fees.makerRate` | fee paid by makers instead of the retail fee and tax |

## Interaction with settlement

Tested in [SETTLEMENT_ROBUSTNESS_V2.md](SETTLEMENT_ROBUSTNESS_V2.md): the effect of a settlement change is measured with unreactive makers, reactive makers, cheaper makers, fewer makers and none.

## Limits

- "Inventory result" starts five minutes after the trade. Another cut would move money between two columns, not change the total.
- There is no competition for entry, no funding cost and no hedging with futures. Vietnamese cash equities have no designated makers of this kind; the group stands for anyone who quotes both sides.
- Real spreads, depth or maker profits were not available for comparison ([DATA_SOURCE_FEASIBILITY.md](DATA_SOURCE_FEASIBILITY.md)).
