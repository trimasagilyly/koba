# Scientific model

What the simulation assumes, in enough detail to criticise it. Settings and units are in [DATA_DICTIONARY.md](DATA_DICTIONARY.md). Default values are **assumptions, not estimates**.

## 1. Purpose and limits

PoliSim is an agent-based model of an order-driven market. It answers: *given these rules and these traders, what follows?* It does not estimate what a real policy would do. An agent-based model alone cannot establish causality in the real world.

## 2. Time

Simulated time only. The day has sessions (default: opening auction 09:00-09:15, continuous 09:15-11:30 and 13:00-14:30, closing auction 14:30-14:45). The default step is 60 seconds, so nothing faster than a minute can be studied. High-frequency trading is therefore **not** modelled, although the market maker requotes about once a minute.

## 3. Fundamental value

Each security has a latent value V. Its log follows a random walk. The daily variance is split into an overnight part (default 20%) and equal parts per step. Innovations share a common market factor with the configured correlation. Jumps are optional and off by default.

V is exogenous. Traders cannot change it, and it has no observable counterpart. "Pricing error" (distance between midpoint and V) is a model quantity only.

## 4. Market mechanism

- **Orders.** Lot, tick, band, session, halt and balance checks. Each rejection has a reason. Cash or shares are reserved when an order is accepted.
- **Continuous trading.** Price priority, then time priority. A trade takes the price of the resting order.
- **Auctions.** One price: maximum executable volume, then minimum imbalance, then closest to the reference price.
- **Market orders** are bounded by the band or a collar. The unfilled part is cancelled.
- **Self-trades** are prevented.
- **Settlement.** Shares and cash become usable after separate lags, at the open or at a set time. Until then they are claims: they count as wealth but cannot be used.
- **Costs** are charged in whole VND to a fee account.
- **Short selling, margin, halts, circuit breaker** exist and are off by default. There are no forced liquidations.

All money and shares are integers. At the end of every simulated day the engine checks that total cash plus fees and total shares per security equal their initial values exactly.

## 5. Traders

Population (how many), wealth (how much) and participation (how often) are three separate settings. An agent acts in a step with probability 1 - exp(-rate x minutes). Active agents act in random order. Each has a watch list. W is the agent's wealth, m the midpoint.

| Strategy | Rule |
|---|---|
| Fundamentalist | Sees V with a delay (5 min) and a fixed personal log bias. Trades if abs(log(signal / m)) exceeds a personal threshold. Size grows with the gap, up to 3 times the base. Never pays more than its reservation price |
| Momentum | z = log(EMA fast / EMA slow) divided by baseline volatility over the slow horizon. Trades in the direction of z beyond a threshold, unless RSI is extreme |
| Noise | Random side and size. Market order with probability 0.2, otherwise a limit order at an exponential distance |
| Market maker | See below |
| Volatility-sensitive maker | Same, but widens its quotes as volatility rises and withdraws above a ratio |
| Liquidity-constrained | A random cash need. Sells its largest position with market orders when short of cash |
| Institutional | Constant equal-weight mix, traded in small child orders |
| Risk target | Scales exposure so that average volatility meets a target |
| Passive index | Capitalisation weights |

**Market maker.** Inspired by Avellaneda and Stoikov (2008). In tick units, with inventory q measured in quote sizes relative to the starting inventory, volatility s, risk aversion g, fill decay k and horizon H:

- reservation price = m - q g s^2 H
- half-spread = g s^2 H / 2 + ln(1 + g / k) / g

Departures from the paper: a rolling horizon instead of a terminal time, normalised inventory, a public volatility estimate, tick rounding, no crossing, and budget limits. It is not claimed to be optimal here.

Strategies never look at the settlement rule. A settlement change reaches them **only** through the cash and shares they can use. Agents do not learn. Any change in behaviour must be entered as an explicit treatment.

A direct consequence: a settlement rule has exactly zero effect until it first blocks an order. In the tiny preset (one seed checked) nothing is blocked within 10 days, and T+2 and T+0 give identical outcomes.

## 6. Experiments

- The unit of inference is the **replication** (one seed), never the trade or the minute.
- By default the same seeds are used in every arm (common random numbers), so differences are paired. Random streams are keyed by step and agent, so a change in one agent's behaviour does not shift the random numbers of the others.
- "Controlled" designs may differ only in declared treatment variables. Bundled changes must be declared as "behavioural".

## 7. Statistics

Paired mean difference (Welch if unpaired), t-test and Wilcoxon, 95% percentile bootstrap (5,000 resamples), standardised effect dz, smallest effect detectable with 80% power. Holm correction for primary outcomes, Benjamini-Hochberg for secondary ones. Interactions are contrasts of treatment effects between factor levels.

With enough replications any non-zero model effect becomes significant. Read sizes, not p-values.

## 8. Optional day-to-day mechanisms (Phase II)

All are off by default, and then results are bit-identical to Phase I. Notation: r is the day's index log return, e and u are fresh standard normal and uniform draws, x(d) is the value for day d.

**News with changing variance (imposed from outside).** The news of day d is multiplied by the square root of h(d), whose long-run mean is 1.

| Kind | Process | Stationary if | Start |
|---|---|---|---|
| `logsv` | log h = y - s²/2, y(d) = p y(d-1) + sqrt(1 - p²) s e | p < 1 | long-run distribution |
| `garch` | h(d) = 1 - a - b + a z²(d-1) + b h(d-1), z = realised news / its long-run size | a + b < 1 | 1 |
| `regime` | calm or turbulent day, two-state Markov chain with autocorrelation p | p < 1 | long-run distribution |

**Attention.** Fast and slow averages of r² give an activity factor (fast / slow)^(k/2), limited to a range. It multiplies how often everybody except makers acts. Stable by construction, because the factor is bounded and relative to its own past.

**Strategy switching.** Fundamentalists and trend followers reconsider with a fixed daily probability. The chance of choosing trend following is a logistic function of predisposition + herding x (majority - minority) - misalignment x (gap between price and value, in daily volatilities)². In the spirit of Lux and Marchesi (1999) and Franke and Westerhoff (2012), much simplified.

**Order-flow persistence.** Noise traders buy with probability (1 + f)/2, where f follows an AR(1) limited to [-1, 1]. It moves prices, not only activity.

**Reacting makers.** Described in [MARKET_MAKER_ECONOMICS.md](MARKET_MAKER_ECONOMICS.md).

**Warm-up.** The market can trade for some days before the observed window. Holdings, book, open settlement claims, traders' memories and random streams are carried over exactly. With a *common* warm-up all arms start from one identical state, and the policy differs only from the first observed day.

## 9. What was wrong in the original engine

Each item is kept as an executable test in `tests/legacy-defects.test.ts`.

| Defect | Now |
|---|---|
| Choosing T+0 also changed noise activity, HFT spread and price impact | Settlement changes settlement only |
| Trades executed at prices worse than a party's limit | Trade price is the resting order's limit |
| Gini and wealth valued every share at one proxy price | Each position is valued at its own price |
| Results not reproducible (Math.random, wall clock) | Seeded; equal hashes across processes and in the browser |
| 1H, 1D and 1W all covered about five simulated days | One explicit calendar |
| Same cash could back several orders | Reservation at acceptance |
| Short orders were created that could never execute | Rejected with a reason, or executed with a tracked loan |
| Trader mix silently changed total wealth | Total wealth is exact and independent of the mix |
| Screens stated conclusions about T+0 in advance | Removed |

## Reference

Avellaneda, M. and Stoikov, S. (2008). High-frequency trading in a limit order book. *Quantitative Finance* 8(3), 217-224.
Franke, R. and Westerhoff, F. (2012). Structural stochastic volatility in asset pricing dynamics: Estimation and model contest. *Journal of Economic Dynamics and Control* 36(8), 1193-1211.
Lux, T. and Marchesi, M. (1999). Scaling and criticality in a stochastic multi-agent model of a financial market. *Nature* 397, 498-500.
