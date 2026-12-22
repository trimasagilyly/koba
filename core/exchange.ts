/** Exchange: validates orders, reserves balances, matches, and reports every outcome with a reason. */
import { OrderBook, clearingPrice, BUY, SELL, type Order, type Side } from "./book.ts";
import { tickSizeAt, type SimConfig } from "./config.ts";
import type { Ledger } from "./ledger.ts";

export const REJECT_REASONS = ["INVALID_QUANTITY", "INVALID_LOT", "INVALID_PRICE", "INVALID_TICK", "OUTSIDE_PRICE_BAND", "INSUFFICIENT_CASH", "INSUFFICIENT_SHARES", "SHORT_LIMIT", "HALTED", "SESSION_CLOSED", "UNKNOWN_ORDER"] as const;
export type RejectReason = (typeof REJECT_REASONS)[number];
export type CancelReason = "USER" | "EXPIRED" | "END_OF_DAY" | "SELF_TRADE" | "MARKET_REMAINDER" | "LIQUIDITY_SHOCK";
export interface Trade { step: number; sec: number; price: number; qty: number; buyer: number; seller: number; buyOrder: number; sellOrder: number; /** 0 = auction */ aggressor: Side | 0; makerStep: number }
export interface Listener {
  submit?(o: Order): void;
  reject?(agent: number, sec: number, side: Side, qty: number, reason: RejectReason): void;
  trade?(t: Trade): void;
  cancel?(o: Order, qty: number, reason: CancelReason): void;
}
export type Mode = "closed" | "auction" | "continuous";

export class Exchange {
  readonly books: OrderBook[]; readonly lastPrice: Float64Array; readonly referencePrice: Float64Array;
  readonly bandLow: Float64Array; readonly bandHigh: Float64Array; readonly halted: Uint8Array;
  /** 1 for agents charged `fees.makerRate`. Empty = nobody. */ makerFee: Uint8Array = new Uint8Array(0);
  mode: Mode = "closed"; step = 0; day = 0; nextOrderId = 1;
  private readonly rules: SimConfig["rules"]; private readonly ledger: Ledger; private readonly listener: Listener;
  private readonly open = new Map<number, Order>();
  private readonly byAgent: Order[][]; private readonly expiries = new Map<number, number[]>();
  constructor(rules: SimConfig["rules"], ledger: Ledger, initial: ArrayLike<number>, listener: Listener = {}) {
    this.rules = rules; this.ledger = ledger; this.listener = listener;
    const n = initial.length;
    this.books = Array.from({ length: n }, () => new OrderBook());
    this.lastPrice = Float64Array.from(initial); this.referencePrice = Float64Array.from(initial);
    this.bandLow = new Float64Array(n); this.bandHigh = new Float64Array(n); this.halted = new Uint8Array(n);
    this.byAgent = Array.from({ length: ledger.nAgents }, () => []);
    for (let s = 0; s < n; s++) this.setReference(s, initial[s]);
  }
  roundTick(price: number, dir: -1 | 1): number { // dir -1: down, +1: up
    const t = tickSizeAt(this.rules.tickSchedule, price), q = price / t;
    return Math.max(t, (dir < 0 ? Math.floor(q + 1e-9) : Math.ceil(q - 1e-9)) * t);
  }
  /** Band limits are rounded inward so no permissible price breaches the stated percentage. */
  setReference(s: number, price: number) {
    this.referencePrice[s] = price;
    const b = this.rules.priceBandPct;
    this.bandLow[s] = b === null ? 0 : this.roundTick(price * (1 - b / 100), 1);
    this.bandHigh[s] = b === null ? Infinity : this.roundTick(price * (1 + b / 100), -1);
  }
  private feeNeed(price: number, qty: number) { return price * qty + Math.ceil(price * qty * this.rules.fees.buyRate) + 1; }
  buyingPower(a: number): number {
    const l = this.rules.leverage.maxLeverage;
    return l <= 1 ? this.ledger.cash[a] : this.ledger.cash[a] + (l - 1) * Math.max(0, this.ledger.nav(a, this.lastPrice));
  }
  sellable(a: number, s: number): number {
    const own = this.ledger.shares[a * this.ledger.nSec + s];
    if (!this.rules.shortSelling.enabled) return own;
    let borrowedValue = 0;
    for (let k = 0; k < this.ledger.nSec; k++) borrowedValue += this.ledger.borrowed[a * this.ledger.nSec + k] * this.lastPrice[k];
    const room = this.rules.shortSelling.maxShortToNav * Math.max(0, this.ledger.nav(a, this.lastPrice)) - borrowedValue;
    return own + Math.max(0, Math.floor(room / this.lastPrice[s]));
  }
  openOrders(a: number): Order[] { const l = this.byAgent[a]; if (l.some((o) => !o.live)) this.byAgent[a] = l.filter((o) => o.live); return this.byAgent[a]; }

  /** price = null submits a market order (protected at the band or collar; the remainder never rests in continuous trading). */
  submit(agent: number, sec: number, side: Side, qty: number, price: number | null, ttlSteps = Infinity): Order | RejectReason {
    const fail = (r: RejectReason) => { this.listener.reject?.(agent, sec, side, qty, r); return r; };
    if (this.mode === "closed") return fail("SESSION_CLOSED");
    if (this.halted[sec]) return fail("HALTED");
    if (!Number.isInteger(qty) || qty <= 0) return fail("INVALID_QUANTITY");
    if (qty % this.rules.lotSize) return fail("INVALID_LOT");
    const market = price === null;
    if (price === null) {
      const c = this.rules.marketOrderCollarPct / 100, ref = this.lastPrice[sec];
      price = side === BUY ? Math.min(this.bandHigh[sec], this.roundTick(ref * (1 + c), -1)) : Math.max(this.bandLow[sec], this.roundTick(ref * (1 - c), 1));
    }
    if (!Number.isFinite(price) || price <= 0) return fail("INVALID_PRICE");
    if (price % tickSizeAt(this.rules.tickSchedule, price)) return fail("INVALID_TICK");
    if (price < this.bandLow[sec] || price > this.bandHigh[sec]) return fail("OUTSIDE_PRICE_BAND");
    let reservedCash = 0;
    if (side === BUY) {
      reservedCash = this.feeNeed(price, qty);
      if (reservedCash > this.buyingPower(agent)) return fail("INSUFFICIENT_CASH");
      this.ledger.reserveCash(agent, reservedCash);
    } else {
      if (qty > this.sellable(agent, sec)) return fail(this.rules.shortSelling.enabled ? "SHORT_LIMIT" : "INSUFFICIENT_SHARES");
      this.ledger.reserveShares(agent, sec, qty);
    }
    const o: Order = { id: this.nextOrderId++, agent, sec, side, price, qty, remaining: qty, step: this.step, expiryStep: this.step + ttlSteps, market, reservedCash, live: true, arrivalMid: this.books[sec].mid() };
    this.listener.submit?.(o);
    // In an auction, own crossing orders are pulled at entry, so an uncross can never self-trade.
    if (this.mode === "auction") for (const r of [...this.openOrders(agent)]) {
      if (r.sec === sec && r.side !== side && (price - r.price) * side >= 0) {
        if (this.rules.selfTrade === "cancelResting") this.cancel(r.id, "SELF_TRADE");
        else { this.finish(o, "SELF_TRADE"); return o; }
      }
    }
    if (this.mode === "continuous") this.match(o);
    if (o.live) {
      if (market && this.mode === "continuous") this.finish(o, "MARKET_REMAINDER");
      else { this.books[sec].side(side).add(o); this.open.set(o.id, o); this.byAgent[agent].push(o); this.scheduleExpiry(o); }
    }
    return o;
  }
  /** Release reservations of an order that is not resting in the book. */
  private finish(o: Order, reason: CancelReason) { const q = o.remaining; o.remaining = 0; o.live = false; this.release(o, q); this.listener.cancel?.(o, q, reason); }
  private release(o: Order, q: number) {
    if (o.side === BUY) { this.ledger.releaseCash(o.agent, o.reservedCash); o.reservedCash = 0; }
    else if (q > 0) this.ledger.releaseShares(o.agent, o.sec, q);
  }
  cancel(id: number, reason: CancelReason = "USER"): boolean {
    const o = this.open.get(id);
    if (!o || !o.live) return false;
    const q = o.remaining;
    this.books[o.sec].side(o.side).reduce(o, q); this.open.delete(id);
    this.release(o, q); this.listener.cancel?.(o, q, reason);
    return true;
  }
  /** Quantity reduction at the same price keeps priority; anything else is cancel-replace (loses priority). */
  modify(id: number, qty: number, price: number): Order | RejectReason {
    const o = this.open.get(id);
    if (!o || !o.live) return "UNKNOWN_ORDER";
    if (price === o.price && qty < o.remaining && qty > 0 && qty % this.rules.lotSize === 0) {
      const cut = o.remaining - qty;
      this.books[o.sec].side(o.side).reduce(o, cut);
      if (o.side === BUY) { const free = Math.max(0, o.reservedCash - this.feeNeed(price, qty)); o.reservedCash -= free; this.ledger.releaseCash(o.agent, free); }
      else this.ledger.releaseShares(o.agent, o.sec, cut);
      this.listener.cancel?.(o, cut, "USER");
      return o;
    }
    this.cancel(id);
    return this.submit(o.agent, o.sec, o.side, qty, price, o.expiryStep - this.step);
  }
  private match(o: Order) {
    const opp = this.books[o.sec].side(-o.side as Side);
    for (let r = opp.bestOrder(); r && o.remaining > 0 && (o.price - r.price) * o.side >= 0; r = opp.bestOrder()) {
      if (r.agent === o.agent) {
        if (this.rules.selfTrade === "cancelResting") { this.cancel(r.id, "SELF_TRADE"); continue; }
        this.finish(o, "SELF_TRADE"); return;
      }
      const q = Math.min(o.remaining, r.remaining);
      o.remaining -= q; if (!o.remaining) o.live = false;
      opp.reduce(r, q);
      this.execute(o.side === BUY ? o : r, o.side === BUY ? r : o, q, r.price, o.side, r.step); // maker's price
    }
  }
  private execute(b: Order, s: Order, q: number, price: number, aggressor: Side | 0, makerStep: number) {
    const value = q * price, f = this.rules.fees;
    const mk = f.makerRate, buyFee = Math.floor(value * (mk !== undefined && this.makerFee[b.agent] ? mk : f.buyRate)), sellFee = mk !== undefined && this.makerFee[s.agent] ? Math.floor(value * mk) : Math.floor(value * f.sellRate) + Math.floor(value * f.sellTaxRate);
    this.ledger.trade(b.agent, s.agent, b.sec, q, price, buyFee, sellFee, this.day, this.rules.settlement);
    b.reservedCash -= value + buyFee;
    const need = b.remaining ? this.feeNeed(b.price, b.remaining) : 0; // return price improvement at once
    if (b.reservedCash > need) { this.ledger.releaseCash(b.agent, b.reservedCash - need); b.reservedCash = need; }
    this.lastPrice[b.sec] = price;
    if (!b.live) this.open.delete(b.id);
    if (!s.live) this.open.delete(s.id);
    this.listener.trade?.({ step: this.step, sec: b.sec, price, qty: q, buyer: b.agent, seller: s.agent, buyOrder: b.id, sellOrder: s.id, aggressor, makerStep });
  }
  /** Uncross one security at a single price. Unfilled market orders are cancelled; limit orders stay. */
  uncross(sec: number) {
    const book = this.books[sec], c = this.halted[sec] ? null : clearingPrice(book, this.referencePrice[sec]);
    if (c) {
      let left = c.volume;
      while (left > 0) {
        const b = book.bids.bestOrder()!, s = book.asks.bestOrder()!, q = Math.min(left, b.remaining, s.remaining);
        book.bids.reduce(b, q); book.asks.reduce(s, q); left -= q;
        this.execute(b, s, q, c.price, 0, Math.min(b.step, s.step));
      }
    }
    for (const side of [book.bids, book.asks]) for (const o of [...side.orders()]) if (o.market) this.cancel(o.id, "MARKET_REMAINDER");
    return c;
  }
  private scheduleExpiry(o: Order) {
    if (o.expiryStep === Infinity) return;
    const b = this.expiries.get(o.expiryStep);
    if (b) b.push(o.id); else this.expiries.set(o.expiryStep, [o.id]);
  }
  expire() { for (const [t, ids] of this.expiries) if (t <= this.step) { for (const id of ids) this.cancel(id, "EXPIRED"); this.expiries.delete(t); } }
  cancelAll(reason: CancelReason) { for (const o of [...this.open.values()]) this.cancel(o.id, reason); }
  cancelFraction(sec: number, fraction: number, reason: CancelReason, pick: () => number) {
    for (const side of [this.books[sec].bids, this.books[sec].asks]) for (const o of [...side.orders()]) if (pick() < fraction) this.cancel(o.id, reason);
  }
  get openCount() { return this.open.size; }
}
export { BUY, SELL };
