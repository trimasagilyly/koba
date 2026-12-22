/**
 * Unified portfolio accounting. One instance is the single source of truth for cash,
 * inventory, NAV, P&L, Gini, Lorenz and every wealth statistic.
 *
 * Identities (asserted by `audit()`):
 *   sum(cash + reservedCash + receivableCash) + feeAccount            = initial cash
 *   sum(shares + reserved + receivable - borrowed) for each security  = issued shares
 * All monetary amounts are integer VND, so the identities hold exactly, not approximately.
 *
 * Trade-date accounting: at a trade the buyer's cash and the seller's shares leave their
 * accounts for the clearing house; the counter-claims are `receivable*` until settlement.
 */
import type { SettlementLeg } from "./clock.ts";
import { settlementDue } from "./clock.ts";

interface Bucket { day: number; sec: number; kind: 0 | 1; agents: number[]; secs: number[]; amounts: number[] }

export interface LedgerState { cash: number[]; receivableCash: number[]; shares: number[]; receivableShares: number[]; borrowed: number[]; pending: Bucket[] }
export class Ledger {
  readonly nAgents: number; readonly nSec: number;
  readonly cash: Float64Array; readonly reservedCash: Float64Array; readonly receivableCash: Float64Array;
  readonly shares: Float64Array; readonly reservedShares: Float64Array; readonly receivableShares: Float64Array; readonly borrowed: Float64Array;
  readonly realized: Float64Array; readonly feesPaid: Float64Array; readonly avgCost: Float64Array;
  feeAccount = 0;
  private initialCash = 0; private issued: Float64Array; private pending: Bucket[] = [];

  constructor(nAgents: number, nSec: number) {
    this.nAgents = nAgents; this.nSec = nSec;
    const a = () => new Float64Array(nAgents), as = () => new Float64Array(nAgents * nSec);
    this.cash = a(); this.reservedCash = a(); this.receivableCash = a(); this.realized = a(); this.feesPaid = a();
    this.shares = as(); this.reservedShares = as(); this.receivableShares = as(); this.borrowed = as(); this.avgCost = as();
    this.issued = new Float64Array(nSec);
  }
  /** Record the opening balances as the conservation baseline. */
  seal(prices: ArrayLike<number>) {
    this.initialCash = 0; this.issued.fill(0);
    for (let a = 0; a < this.nAgents; a++) {
      this.initialCash += this.cash[a];
      for (let s = 0; s < this.nSec; s++) { const i = a * this.nSec + s; this.issued[s] += this.shares[i]; this.avgCost[i] = prices[s]; }
    }
  }
  /** Balances at the end of a day (no open orders, hence nothing reserved). */
  snapshot(): LedgerState { return { cash: [...this.cash], receivableCash: [...this.receivableCash], shares: [...this.shares], receivableShares: [...this.receivableShares], borrowed: [...this.borrowed], pending: structuredClone(this.pending) }; }
  /** Load balances and start new books at `marks`: fees, realised gains and cost prices restart, claims in settlement stay as agreed. */
  restore(x: LedgerState, marks: ArrayLike<number>) {
    this.cash.set(x.cash); this.receivableCash.set(x.receivableCash); this.shares.set(x.shares); this.receivableShares.set(x.receivableShares); this.borrowed.set(x.borrowed);
    this.reservedCash.fill(0); this.reservedShares.fill(0); this.pending = structuredClone(x.pending); this.initialCash = 0; this.issued.fill(0);
    for (let a = 0; a < this.nAgents; a++) { this.initialCash += this.totalCash(a); for (let s = 0; s < this.nSec; s++) { this.issued[s] += this.position(a, s); this.avgCost[a * this.nSec + s] = marks[s]; } }
  }
  issuedShares(s: number) { return this.issued[s]; }
  /** Net economic position (trade date basis). */
  position(a: number, s: number) { const i = a * this.nSec + s; return this.shares[i] + this.reservedShares[i] + this.receivableShares[i] - this.borrowed[i]; }
  totalCash(a: number) { return this.cash[a] + this.reservedCash[a] + this.receivableCash[a]; }
  nav(a: number, marks: ArrayLike<number>) {
    let v = this.totalCash(a);
    for (let s = 0, i = a * this.nSec; s < this.nSec; s++, i++) v += (this.shares[i] + this.reservedShares[i] + this.receivableShares[i] - this.borrowed[i]) * marks[s];
    return v;
  }
  unrealized(a: number, marks: ArrayLike<number>) {
    let v = 0;
    for (let s = 0; s < this.nSec; s++) v += this.position(a, s) * (marks[s] - this.avgCost[a * this.nSec + s]);
    return v;
  }

  // ---- reservations -------------------------------------------------------
  reserveCash(a: number, amount: number) { this.cash[a] -= amount; this.reservedCash[a] += amount; }
  releaseCash(a: number, amount: number) { this.reservedCash[a] -= amount; this.cash[a] += amount; }
  /** Reserve q shares; any shortfall is drawn from the lending pool (caller must have checked permission). */
  reserveShares(a: number, s: number, q: number) {
    const i = a * this.nSec + s, shortfall = Math.max(0, q - this.shares[i]);
    this.borrowed[i] += shortfall; this.shares[i] += shortfall - q; this.reservedShares[i] += q;
  }
  releaseShares(a: number, s: number, q: number) { this.reservedShares[a * this.nSec + s] -= q; this.deliver(a, s, q); }
  private deliver(a: number, s: number, q: number) {
    const i = a * this.nSec + s, repay = Math.min(q, this.borrowed[i]);
    this.borrowed[i] -= repay; this.shares[i] += q - repay;
  }

  // ---- trades and settlement ---------------------------------------------
  private costBasis(a: number, s: number, dq: number, price: number) {
    const i = a * this.nSec + s, pos = this.position(a, s);
    if (pos === 0 || Math.sign(pos) === Math.sign(dq)) this.avgCost[i] = (this.avgCost[i] * Math.abs(pos) + price * Math.abs(dq)) / (Math.abs(pos) + Math.abs(dq));
    else {
      const closed = Math.min(Math.abs(dq), Math.abs(pos));
      this.realized[a] += closed * (price - this.avgCost[i]) * Math.sign(pos);
      if (Math.abs(dq) > Math.abs(pos)) this.avgCost[i] = price;
    }
  }
  /** Buyer pays from reservedCash, seller delivers from reservedShares. Fees already computed (integers). */
  trade(buyer: number, seller: number, s: number, qty: number, price: number, buyFee: number, sellFee: number, day: number, legs: { securities: SettlementLeg; cash: SettlementLeg }) {
    this.costBasis(buyer, s, qty, price); this.costBasis(seller, s, -qty, price);
    const value = qty * price;
    this.reservedCash[buyer] -= value + buyFee;
    this.reservedShares[seller * this.nSec + s] -= qty;
    this.feeAccount += buyFee + sellFee; this.feesPaid[buyer] += buyFee; this.feesPaid[seller] += sellFee;
    const [sd, ss] = settlementDue(legs.securities, day), [cd, cs] = settlementDue(legs.cash, day);
    if (ss < 0) this.deliver(buyer, s, qty);
    else { this.receivableShares[buyer * this.nSec + s] += qty; this.queue(sd, ss, 0, buyer, s, qty); }
    if (cs < 0) this.cash[seller] += value - sellFee;
    else { this.receivableCash[seller] += value - sellFee; this.queue(cd, cs, 1, seller, 0, value - sellFee); }
  }
  private queue(day: number, sec: number, kind: 0 | 1, a: number, s: number, amount: number) {
    let b = this.pending.find((x) => x.day === day && x.sec === sec && x.kind === kind);
    if (!b) this.pending.push((b = { day, sec, kind, agents: [], secs: [], amounts: [] }));
    b.agents.push(a); b.secs.push(s); b.amounts.push(amount);
  }
  /** Settle everything due at or before (day, sec). Returns number of settled obligations. */
  settle(day: number, sec: number): number {
    let n = 0;
    if (!this.pending.length) return 0;
    this.pending = this.pending.filter((b) => {
      if (b.day > day || (b.day === day && b.sec > sec)) return true;
      for (let k = 0; k < b.agents.length; k++) {
        const a = b.agents[k];
        if (b.kind === 0) { this.receivableShares[a * this.nSec + b.secs[k]] -= b.amounts[k]; this.deliver(a, b.secs[k], b.amounts[k]); }
        else { this.receivableCash[a] -= b.amounts[k]; this.cash[a] += b.amounts[k]; }
      }
      n += b.agents.length;
      return false;
    });
    return n;
  }
  pendingObligations() { return this.pending.reduce((n, b) => n + b.agents.length, 0); }
  /** Financing charges go to the fee account so conservation still holds. */
  charge(a: number, amount: number) { this.cash[a] -= amount; this.feeAccount += amount; this.feesPaid[a] += amount; }

  /** Violations of the accounting identities; empty when sound. */
  audit(allowNegativeCash = false): string[] {
    const bad: string[] = [];
    let cash = this.feeAccount;
    const sh = new Float64Array(this.nSec);
    for (let a = 0; a < this.nAgents; a++) {
      cash += this.totalCash(a);
      if (this.reservedCash[a] < 0 || this.receivableCash[a] < 0 || (!allowNegativeCash && this.cash[a] < 0)) bad.push(`agent ${a}: negative cash bucket`);
      for (let s = 0; s < this.nSec; s++) {
        const i = a * this.nSec + s; sh[s] += this.position(a, s);
        if (this.shares[i] < 0 || this.reservedShares[i] < 0 || this.receivableShares[i] < 0 || this.borrowed[i] < 0) bad.push(`agent ${a} security ${s}: negative share bucket`);
      }
    }
    if (cash !== this.initialCash) bad.push(`cash not conserved: ${cash} != ${this.initialCash}`);
    for (let s = 0; s < this.nSec; s++) if (sh[s] !== this.issued[s]) bad.push(`security ${s} not conserved: ${sh[s]} != ${this.issued[s]}`);
    return bad;
  }
}
