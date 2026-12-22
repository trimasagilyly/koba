/** Single source for parameter labels, units and meanings (forms and docs/DATA_DICTIONARY.md are generated from it). */
import type { AgentType } from "./config.ts";
export interface ParamDef { path: string; label: string; unit: string; definition: string; /** Display multiplier: shown value = stored value x scale. */ scale?: number; options?: string[]; nullable?: boolean; toggle?: boolean }
const p = (path: string, label: string, unit: string, definition: string, o: Partial<ParamDef> = {}): ParamDef => ({ path, label, unit, definition, ...o });
const pct = { scale: 100 }, bps = { scale: 10000 };

export const MARKET_PARAMS: Record<string, ParamDef[]> = {
  "Horizon": [
    p("calendar.tradingDays", "Trading days", "days", "Length of the simulation, excluding weekends and listed holidays."),
    p("calendar.startDate", "First date", "date", "First calendar date. Determines weekends only; no historical data are attached to it."),
    p("stepSeconds", "Time step", "simulated s", "Simulated seconds per step. Session lengths must be multiples of it."),
    p("seed", "Random seed", "integer", "Same configuration and seed give an identical event sequence."),
  ],
  "Trading rules": [
    p("rules.lotSize", "Round lot", "shares", "Smallest order quantity and increment."),
    p("rules.priceBandPct", "Daily price band", "%", "Orders outside reference price +/- band are rejected. Empty = no band.", { nullable: true }),
    p("rules.marketOrderCollarPct", "Market-order collar", "%", "Worst price a market order may reach relative to the last price when no band applies."),
    p("rules.orderTtlMinutes", "Order lifetime", "simulated min", "Resting orders expire after this time, and always at the end of the day."),
    p("rules.selfTrade", "Self-trade prevention", "policy", "Which order is cancelled when an agent would trade with itself.", { options: ["cancelResting", "cancelIncoming"] }),
  ],
  "Costs": [
    p("rules.fees.buyRate", "Buy fee", "bps", "Share of traded value charged to the buyer.", bps), p("rules.fees.sellRate", "Sell fee", "bps", "Share of traded value charged to the seller.", bps),
    p("rules.fees.sellTaxRate", "Sale tax", "bps", "Share of traded value charged to the seller, on top of the fee.", bps),
  ],
  "Halts": [
    p("rules.volatilityHalt.enabled", "Volatility halt", "on/off", "Halt one security after a large move inside the window.", { toggle: true }), p("rules.volatilityHalt.movePct", "Move that triggers it", "%", "Absolute midpoint move over the window."),
    p("rules.volatilityHalt.windowMinutes", "Window", "simulated min", "Look-back of the volatility halt."), p("rules.volatilityHalt.haltMinutes", "Halt length", "simulated min", "Duration of a volatility halt."),
    p("rules.marketCircuitBreaker.enabled", "Market-wide breaker", "on/off", "Halt every security when the index falls from the previous close.", { toggle: true }), p("rules.marketCircuitBreaker.dropPct", "Index fall that triggers it", "%", "Fall from the previous index close; at most once per day."), p("rules.marketCircuitBreaker.haltMinutes", "Breaker length", "simulated min", "Duration of a market-wide halt."),
  ],
  "Short selling and margin": [
    p("rules.shortSelling.enabled", "Short selling", "on/off", "Allow selling borrowed shares. Not permitted for Vietnamese cash equities.", { toggle: true }), p("rules.shortSelling.maxShortToNav", "Short limit", "x NAV", "Largest short value relative to net asset value."), p("rules.shortSelling.borrowRateAnnual", "Borrow rate", "% per year", "Charged daily on borrowed value.", pct),
    p("rules.leverage.maxLeverage", "Maximum leverage", "x NAV", "1 = no margin borrowing."), p("rules.leverage.marginRateAnnual", "Margin rate", "% per year", "Charged daily on negative cash.", pct),
  ],
  "Latent fundamental value": [
    p("fundamental.overnightVarianceShare", "Overnight variance", "% of daily", "Part of the daily variance realised between sessions.", pct), p("fundamental.jumpsPerDay", "Jumps", "per day", "Mean number of jumps per security and day (Poisson)."), p("fundamental.jumpStd", "Jump size", "% (std.)", "Standard deviation of the log jump.", pct),
  ],
};
export const RISK_PARAMS: ParamDef[] = [
  p("risk.maxPositionWeight", "Largest position", "% of NAV", "No order may lift one security above this share of an agent's NAV.", pct), p("risk.watchlistSize", "Securities followed", "count", "Each agent trades only a random subset of this size. Institutional, risk-target and index investors follow all."),
  p("wealth.total", "Total wealth", "VND", "Cash plus shares of all agents. Distributed exactly, whatever the population."),
  p("wealth.mode", "Wealth allocation", "rule", "groupShares: groups own fixed shares of wealth, so changing head counts does not move wealth between groups. perCapita: wealth follows head count.", { options: ["groupShares", "perCapita"] }),
];
export const GROUP_PARAMS: (Omit<ParamDef, "path"> & { path: "population" | "wealth.groupShares" | "wealth.cashRatio" | "wealth.dispersion" | "participation" })[] = [
  { path: "population", label: "Agents", unit: "count", definition: "Number of agents of this type. Does not change group wealth when wealth is allocated by group shares." },
  { path: "wealth.groupShares", label: "Wealth share", unit: "%", definition: "Group share of total wealth, rescaled over the populated groups.", scale: 100 },
  { path: "wealth.cashRatio", label: "Cash", unit: "% of wealth", definition: "Part of initial wealth held in cash.", scale: 100 },
  { path: "wealth.dispersion", label: "Dispersion", unit: "sd of log", definition: "Within-group inequality: standard deviation of log wealth." },
  { path: "participation", label: "Participation", unit: "decisions/min", definition: "Mean decisions per agent and simulated minute (Poisson activation)." },
];
export const AGENT_INFO: Record<AgentType, { label: string; summary: string; params: ParamDef[] }> = {
  fundamentalist: { label: "Fundamentalist", summary: "Observes the latent value with a delay and a private bias; trades when the price deviates by more than a personal threshold, at a limit no worse than its reservation price.", params: [
    p("strategies.fundamentalist.signalStd", "Signal bias", "% (std.)", "Spread of private valuation errors, fixed per agent.", pct), p("strategies.fundamentalist.thresholdMean", "Threshold", "% mean", "Mean gap needed before trading; personal values range from 0.5 to 1.5 times this.", pct), p("strategies.fundamentalist.infoDelayMinutes", "Information delay", "simulated min", "Age of the value observed."),
    p("strategies.fundamentalist.orderNavFraction", "Order size", "% of NAV", "Base size; scales up to three times with the gap.", pct), p("strategies.fundamentalist.maxCrossTicks", "Crossing limit", "ticks", "How far through the touch an order may be priced.")] },
  momentum: { label: "Momentum", summary: "Compares fast and slow averages of log price over a personal horizon, scaled by expected volatility, and follows the trend.", params: [
    p("strategies.momentum.thresholdMean", "Threshold", "sd", "Mean trend strength needed before trading."), p("strategies.momentum.orderNavFraction", "Order size", "% of NAV", "Value of one order.", pct), p("strategies.momentum.aggressivenessTicks", "Aggressiveness", "ticks", "How far through the touch orders are priced."), p("strategies.momentum.rsiCeiling", "RSI ceiling", "0-100", "No buying above this RSI, no selling below 100 minus it.")] },
  noise: { label: "Noise", summary: "Random direction, size and price: a mix of market orders and limit orders placed around the midpoint.", params: [
    p("strategies.noise.marketOrderProb", "Market orders", "%", "Probability that an order is a market order.", pct), p("strategies.noise.limitOffsetTicks", "Limit distance", "ticks (mean)", "Mean distance of limit orders from the midpoint (exponential)."), p("strategies.noise.orderNavFraction", "Order size", "% of NAV (mean)", "Mean order value.", pct)] },
  marketMaker: { label: "Market maker", summary: "Quotes both sides around an inventory-adjusted reservation price. Inspired by Avellaneda and Stoikov (2008), with a rolling horizon, a tick-based arrival decay and share inventories limited by settlement.", params: [
    p("strategies.marketMaker.riskAversion", "Risk aversion", "per tick", "Penalty on inventory risk; moves and widens quotes."), p("strategies.marketMaker.kappaPerTick", "Arrival decay", "per tick", "Assumed decline of fill intensity with distance."), p("strategies.marketMaker.horizonMinutes", "Risk horizon", "simulated min", "Rolling horizon replacing the fixed terminal time of the paper."),
    p("strategies.marketMaker.spreadMultiplier", "Spread multiplier", "x", "Scales the model half-spread. 1 = as derived."), p("strategies.marketMaker.quoteNavFraction", "Quote size", "% of NAV", "Value quoted on each side.", pct), p("strategies.marketMaker.minHalfSpreadTicks", "Smallest half-spread", "ticks", "Lower bound on the half-spread.")] },
  liquidityConstrained: { label: "Liquidity-constrained", summary: "Faces random cash needs. Sells its largest position with market orders when cash is short; reinvests patiently when it is not.", params: [
    p("strategies.liquidityConstrained.targetCashRatio", "Target cash", "% of NAV", "Mean desired cash.", pct), p("strategies.liquidityConstrained.needStd", "Cash-need volatility", "% of NAV", "Standard deviation of the need at each decision.", pct), p("strategies.liquidityConstrained.tolerance", "Tolerance", "% of NAV", "Deviation accepted without trading.", pct), p("strategies.liquidityConstrained.orderNavFraction", "Order size", "% of NAV", "Largest order.", pct)] },
  institutional: { label: "Institutional", summary: "Rebalances toward a fixed value-weighted portfolio in small child orders.", params: [
    p("strategies.institutional.tolerance", "Tolerance", "% of NAV", "Weight deviation accepted without trading.", pct), p("strategies.institutional.childNavFraction", "Child order", "% of NAV", "Largest child order.", pct)] },
  volSensitiveMaker: { label: "Volatility-sensitive maker", summary: "A market maker that widens quotes when short-run volatility exceeds its normal level, and withdraws beyond a limit.", params: [
    p("strategies.volSensitiveMaker.withdrawVolRatio", "Withdrawal level", "x normal", "Stops quoting above this volatility ratio."), p("strategies.volSensitiveMaker.widenPerVolRatio", "Widening", "x per unit", "Extra spread per unit of excess volatility ratio.")] },
  riskTarget: { label: "Risk target", summary: "Holds more shares when recent volatility is low and fewer when it is high, so that portfolio risk stays near a target.", params: [
    p("strategies.riskTarget.annualVolTarget", "Volatility target", "% per year", "Desired portfolio volatility.", pct), p("strategies.riskTarget.maxExposure", "Largest exposure", "% of NAV", "Cap on the share of wealth in equities.", pct), p("strategies.riskTarget.tolerance", "Tolerance", "% of NAV", "Deviation accepted without trading.", pct), p("strategies.riskTarget.childNavFraction", "Child order", "% of NAV", "Largest child order.", pct)] },
  passiveIndex: { label: "Passive index", summary: "Holds the capitalisation-weighted market and trades only when weights drift.", params: [
    p("strategies.passiveIndex.targetExposure", "Exposure", "% of NAV", "Share of wealth held in the index.", pct), p("strategies.passiveIndex.tolerance", "Tolerance", "% of NAV", "Weight deviation accepted without trading.", pct), p("strategies.passiveIndex.childNavFraction", "Child order", "% of NAV", "Largest child order.", pct)] },
};
