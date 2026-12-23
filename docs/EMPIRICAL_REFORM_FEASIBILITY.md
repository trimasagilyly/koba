# Can the 2022 settlement reform be studied empirically?

**Answer: not with the data this project has.** No credible causal estimate was obtained, and none is claimed. A within-stock design with intraday data could work. This page gives the reasons and the numbers.

## What changed

Settlement already happened on the second day after the trade (T+2), but after the close, so bought shares could be sold from the morning of T+3. Since 29 August 2022 settlement happens before noon on T+2 and the shares can be sold that afternoon. The gain is **one afternoon session**.

| Date | Event | Evidence |
|---|---|---|
| about 29 June 2022 | the draft is reported in the press | press excerpt |
| 19 August 2022 | Decisions 109 and 110 signed | Decision 109 read |
| 25 August 2022 | first trades that settle under the new timetable | press excerpt |
| **29 August 2022** | in force; first sales on the T+2 afternoon | Decision 109, Art. 2; HNX bulletin |
| 12 September 2022 | HOSE starts odd-lot trading | HOSE notice read |
| 16 September 2022 | Decree 65 tightens corporate bond issues | legal database |
| 23 September 2022 | policy rate raised by one point | press excerpt |
| October 2022 | second rate rise, arrest of a large property developer's chair | press excerpts |

Sources and links: [PRIMARY_RULES_VERIFICATION.md](PRIMARY_RULES_VERIFICATION.md).

Two problems follow at once. The reform was public two months ahead, so prices and habits could adapt early. And only about ten trading days separate it from the next market-wide change.

## Designs considered

| Design | Verdict | Reason |
|---|---|---|
| Event study of returns | not suitable | the content was known before; an effect on price levels is not the question |
| Before/after or interrupted time series on daily data | **tested, cannot separate** | see below |
| Difference-in-differences, HNX or UPCoM as control | not valid | the depository's rule covers all exchanges: the "controls" were treated |
| ETFs, funds, covered warrants as control | not valid | named among the treated instruments |
| Index futures as control | weak | not treated directly, but linked to shares by hedging |
| Synthetic control from foreign markets | not done | needs daily volume of several foreign markets; Vietnamese shocks of autumn 2022 would still fall on the treated unit only |
| Exposure design: stocks with more short-horizon traders react more | possible with other data | exposure must be measured before July 2022 from account or order data |
| **Within-stock, afternoon against morning** | **most credible** | only the T+2 afternoon gained sellers. Compares the same stock on the same day, so market-wide news cancels. Needs intraday data |
| January 2016 change (T+3 to T+2) as placebo | open | possibly changed settlement risk but not the first resale session; Decision 211/2015 not read; the dates lie inside a sealed data window |

## The test that was run

`research/studies/reform_2022.py`, results in `research/benchmarks/phase2/reform_2022.json`. Four daily outcomes (value traded, absolute return, high-low range, Amihud illiquidity), the index and the mean of 30 large stocks, windows of 10, 20 and 60 days, with and without a trend. The change at the reform is compared with the change around every other day from 2017 to 2026.

| | Result |
|---|---|
| Comparisons | 48 |
| Below 5% | 1 (range of the index, 60 days, before/after). About two would be expected by chance; none survives correction |
| Value traded, 20 days, before/after, index | -0.21 in logs, placebo p = 0.34 |
| Smallest change in value traded that the design can tell from ordinary weeks | 0.38 to 0.64 in logs, that is **about 45% to 90%** |
| Same for the mean absolute return | about 0.7 to 1.7 percentage points a day |

**Reading.** This is not evidence that the reform had no effect. The design is too weak to see anything but an enormous one. The single result below 5% uses a window that contains all the other events in the table.

The 30 stocks were chosen for size today, so the sample has survivorship bias. For a placebo comparison within the same stocks this matters less than for return studies, but it limits generality.

## What a real study would need

1. Intraday trades with time stamps for HOSE stocks from March to September 2022, by session. No open source was found; see [DATA_SOURCE_FEASIBILITY.md](DATA_SOURCE_FEASIBILITY.md).
2. A pre-registered outcome: the afternoon share of volume, volatility and spread, by stock and day.
3. Window 29 August to 9 September 2022, before odd lots. Ten days and a few hundred stocks; standard errors clustered by day, so effectively ten clusters. Even this design has limited power.
4. Placebos: the same comparison in the weeks around the end of June 2022 (announcement) and on earlier dates.

## Literature

No empirical study of either Vietnamese settlement change was found. The search covered OpenAlex and the web, not Google Scholar or SSRN, and small Vietnamese journals are poorly indexed. **So novelty is not claimed.**

Studies elsewhere concern related but different changes. For the United States (T+3 to T+2, 2017), Baig and co-authors report better liquidity, in *European Financial Management* (abstract read). For China, two studies of the ban on same-day resale disagree on the sign of the volatility effect (search excerpts only). No sign should be treated as established.

## Consequence for PoliSim

The simulator's settlement effects cannot be checked against the 2022 reform at present. They stay statements about a synthetic market.
