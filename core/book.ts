/** Price-time priority limit order book for one security. */
export const BUY = 1, SELL = -1;
export type Side = 1 | -1;
export interface Order {
  id: number; agent: number; sec: number; side: Side; price: number; qty: number; remaining: number;
  step: number; expiryStep: number; market: boolean; reservedCash: number; live: boolean;
  /** Midpoint when the order arrived; NaN if the book was one-sided. */ arrivalMid: number;
}
interface Level { price: number; qty: number; orders: Order[]; head: number }

export class BookSide {
  readonly side: Side;
  /** Sorted so that the BEST price is last (cheap pop/push near the touch). */
  private prices: number[] = []; private levels = new Map<number, Level>();
  constructor(side: Side) { this.side = side; }
  private find(price: number): number { // first index whose price is not worse than `price`
    let lo = 0, hi = this.prices.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if ((this.prices[m] - price) * this.side < 0) lo = m + 1; else hi = m; }
    return lo;
  }
  add(o: Order) {
    let l = this.levels.get(o.price);
    if (!l) { l = { price: o.price, qty: 0, orders: [], head: 0 }; this.levels.set(o.price, l); this.prices.splice(this.find(o.price), 0, o.price); }
    l.orders.push(o); l.qty += o.remaining;
  }
  /** Reduce resting quantity (fill, cancel or amend-down). */
  reduce(o: Order, q: number) {
    const l = this.levels.get(o.price)!;
    l.qty -= q; o.remaining -= q;
    if (o.remaining === 0) o.live = false;
    if (l.qty === 0) { this.levels.delete(l.price); this.prices.splice(this.find(l.price), 1); }
  }
  bestPrice(): number { return this.prices.length ? this.prices[this.prices.length - 1] : NaN; }
  bestOrder(): Order | undefined {
    if (!this.prices.length) return undefined;
    const l = this.levels.get(this.prices[this.prices.length - 1])!;
    while (!l.orders[l.head].live) l.head++;
    if (l.head > 64) { l.orders.splice(0, l.head); l.head = 0; }
    return l.orders[l.head];
  }
  /** Quantity resting in the best n levels. */
  depth(n: number): number { let q = 0; for (let i = this.prices.length - 1, k = 0; i >= 0 && k < n; i--, k++) q += this.levels.get(this.prices[i])!.qty; return q; }
  ladder(n = Infinity): { price: number; qty: number; orders: number }[] {
    const out = [];
    for (let i = this.prices.length - 1; i >= 0 && out.length < n; i--) { const l = this.levels.get(this.prices[i])!; out.push({ price: l.price, qty: l.qty, orders: l.orders.filter((o) => o.live).length }); }
    return out;
  }
  *orders(): Generator<Order> { for (let i = this.prices.length - 1; i >= 0; i--) for (const o of [...this.levels.get(this.prices[i])!.orders]) if (o.live) yield o; }
  get empty() { return this.prices.length === 0; }
}
export class OrderBook {
  readonly bids = new BookSide(BUY); readonly asks = new BookSide(SELL);
  side(s: Side) { return s === BUY ? this.bids : this.asks; }
  /** NaN unless both sides are quoted: a midpoint is never invented. */
  mid() { return (this.bids.bestPrice() + this.asks.bestPrice()) / 2; }
}

/** Single-price call auction: maximise volume, then minimise imbalance, then closest to reference. */
export function clearingPrice(book: OrderBook, reference: number): { price: number; volume: number } | null {
  const bids = book.bids.ladder(), asks = book.asks.ladder();
  if (!bids.length || !asks.length || bids[0].price < asks[0].price) return null;
  let best: { price: number; volume: number; imb: number } | null = null;
  for (const p of new Set([...bids, ...asks].map((l) => l.price))) {
    let d = 0, s = 0;
    for (const l of bids) if (l.price >= p) d += l.qty;
    for (const l of asks) if (l.price <= p) s += l.qty;
    const v = Math.min(d, s), imb = Math.abs(d - s);
    if (v > 0 && (!best || v > best.volume || (v === best.volume && (imb < best.imb || (imb === best.imb && (Math.abs(p - reference) < Math.abs(best.price - reference) || (Math.abs(p - reference) === Math.abs(best.price - reference) && p < best.price))))))) best = { price: p, volume: v, imb };
  }
  return best && { price: best.price, volume: best.volume };
}
