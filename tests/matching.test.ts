import { test } from "node:test"; import assert from "node:assert/strict"; import fc from "fast-check";
import { BUY, SELL, clearingPrice, type Order, type Side } from "../core/book.ts";
import { market, NO_FEES } from "./helpers.ts";
import { SETTLEMENT } from "../core/presets.ts";
const ok = (o: Order | string) => { assert.equal(typeof o, "object", String(o)); return o as Order; };

test("REGRESSION B: trades execute at the resting order's limit, inside both limits", () => {
  const { ex, trades } = market();
  ok(ex.submit(0, 0, SELL, 100, 20100)); ok(ex.submit(1, 0, BUY, 100, 20300));
  assert.equal(trades[0].price, 20100);
  assert.equal(ex.lastPrice[0], 20100);
  assert.ok(Number.isNaN(ex.books[0].mid()), "empty book has no midpoint; last price is not reported as mid");
});
test("price priority, then time priority", () => {
  const { ex, trades } = market();
  const a = ok(ex.submit(0, 0, SELL, 100, 20100)), b = ok(ex.submit(1, 0, SELL, 100, 20050)), c = ok(ex.submit(2, 0, SELL, 100, 20050));
  ex.submit(3, 0, BUY, 300, 20100);
  assert.deepEqual(trades.map((t) => t.sellOrder), [b.id, c.id, a.id]);
});
test("partial fill leaves remainder resting with priority and correct reservation", () => {
  const { ex, L } = market({ fees: NO_FEES });
  const s = ok(ex.submit(0, 0, SELL, 500, 20000)); ex.submit(1, 0, BUY, 200, 20000);
  assert.equal(s.remaining, 300); assert.equal(L.reservedShares[0], 300); assert.equal(ex.books[0].asks.depth(1), 300);
});
test("cancel releases reservations exactly; second cancel is a no-op", () => {
  const { ex, L } = market(); const before = L.cash[0];
  const o = ok(ex.submit(0, 0, BUY, 100, 19000)); assert.ok(L.reservedCash[0] > 1_900_000);
  assert.ok(ex.cancel(o.id)); assert.equal(L.cash[0], before); assert.equal(L.reservedCash[0], 0); assert.equal(ex.cancel(o.id), false);
});
test("orders expire at their time-to-live", () => {
  const { ex, cancels } = market(); ex.submit(0, 0, BUY, 100, 19000, 5);
  ex.step = 4; ex.expire(); assert.equal(ex.openCount, 1); ex.step = 5; ex.expire(); assert.equal(ex.openCount, 0); assert.deepEqual(cancels, ["EXPIRED"]);
});
test("rejections carry explicit reasons", () => {
  const { ex, rejects } = market({}, 4, [20000], 1_000_000, 100);
  ex.submit(0, 0, BUY, 150, 20000); ex.submit(0, 0, BUY, 0, 20000); ex.submit(0, 0, BUY, 100, 20010); ex.submit(0, 0, BUY, 100, 30000);
  ex.submit(0, 0, BUY, 100, 20000); ex.submit(0, 0, SELL, 200, 20000); ex.halted[0] = 1; ex.submit(0, 0, SELL, 100, 20000); ex.mode = "closed"; ex.submit(0, 0, SELL, 100, 20000);
  assert.deepEqual(rejects, ["INVALID_LOT", "INVALID_QUANTITY", "INVALID_TICK", "OUTSIDE_PRICE_BAND", "INSUFFICIENT_CASH", "INSUFFICIENT_SHARES", "HALTED", "SESSION_CLOSED"]);
});
test("REGRESSION G: outstanding orders reserve balances, so cash and shares cannot be double-spent", () => {
  const { ex, rejects } = market({}, 2, [20000], 3_000_000, 100);
  ex.submit(0, 0, BUY, 100, 20000); ex.submit(0, 0, BUY, 100, 20000); ex.submit(0, 0, SELL, 100, 21000); ex.submit(0, 0, SELL, 100, 21000);
  assert.deepEqual(rejects, ["INSUFFICIENT_CASH", "INSUFFICIENT_SHARES"]);
});
test("self-trade prevention, both policies", () => {
  const a = market(); a.ex.submit(0, 0, SELL, 100, 20000); a.ex.submit(0, 0, BUY, 100, 20000);
  assert.equal(a.trades.length, 0); assert.deepEqual(a.cancels, ["SELF_TRADE"]); assert.equal(a.ex.books[0].bids.depth(1), 100);
  const b = market({ selfTrade: "cancelIncoming" }); b.ex.submit(0, 0, SELL, 100, 20000); b.ex.submit(0, 0, BUY, 100, 20000);
  assert.equal(b.trades.length, 0); assert.equal(b.ex.books[0].asks.depth(1), 100);
  const c = market(); c.ex.mode = "auction"; c.ex.submit(0, 0, SELL, 100, 20000); c.ex.submit(0, 0, BUY, 100, 20000); c.ex.uncross(0); assert.equal(c.trades.length, 0);
});
test("market order never rests; its remainder is cancelled", () => {
  const { ex, cancels, trades } = market(); ex.submit(0, 0, SELL, 100, 20000); ex.submit(1, 0, BUY, 300, null);
  assert.equal(trades.length, 1); assert.deepEqual(cancels, ["MARKET_REMAINDER"]); assert.ok(ex.books[0].bids.empty);
});
test("modify: size-down keeps priority, price change loses it", () => {
  const { ex, trades } = market(); const a = ok(ex.submit(0, 0, SELL, 300, 20000)), b = ok(ex.submit(1, 0, SELL, 300, 20000));
  ex.modify(a.id, 100, 20000); ex.submit(2, 0, BUY, 100, 20000); assert.equal(trades[0].sellOrder, a.id);
  ex.modify(b.id, 300, 20050); ex.submit(2, 0, BUY, 100, 20050); assert.notEqual(trades[1].sellOrder, b.id);
});
test("price band is inclusive and rounded inward", () => {
  const { ex } = market({}, 2, [20050]); assert.equal(ex.bandHigh[0], 21450); assert.equal(ex.bandLow[0], 18650); // 21453.5, 18646.5
});
test("call auction maximises executable volume at one price", () => {
  const { ex, trades } = market(); ex.mode = "auction";
  ex.submit(0, 0, BUY, 300, 20200); ex.submit(1, 0, BUY, 200, 20000); ex.submit(2, 0, SELL, 400, 19900); ex.submit(3, 0, SELL, 200, 20100);
  assert.equal(trades.length, 0); const c = clearingPrice(ex.books[0], 20000)!; assert.deepEqual(c, { price: 20000, volume: 400 });
  ex.uncross(0); assert.equal(trades.reduce((s, t) => s + t.qty, 0), 400); assert.ok(trades.every((t) => t.price === 20000));
});
test("REGRESSION G: short sales are rejected when disabled, and executable with a tracked liability when enabled", () => {
  const off = market({}, 2, [20000], 1e10, 0); assert.equal(off.ex.submit(0, 0, SELL, 100, 20000), "INSUFFICIENT_SHARES");
  const on = market({ shortSelling: { enabled: true, maxShortToNav: 0.5, borrowRateAnnual: 0 }, settlement: SETTLEMENT.T0 }, 2, [20000], 1e8, 0);
  on.ex.submit(0, 0, SELL, 100, 20000); on.ex.submit(1, 0, BUY, 100, 20000);
  assert.equal(on.trades.length, 1); assert.equal(on.L.borrowed[0], 100); assert.equal(on.L.position(0, 0), -100); assert.equal(on.ex.submit(0, 0, SELL, 1e6, 20000), "SHORT_LIMIT");
  on.ex.submit(1, 0, SELL, 100, 20000); on.ex.submit(0, 0, BUY, 100, 20000); assert.equal(on.L.borrowed[0], 0); assert.deepEqual(on.L.audit(true), []);
});

// ---- property-based ----
const action = fc.record({ agent: fc.integer({ min: 0, max: 3 }), buy: fc.boolean(), lots: fc.integer({ min: 1, max: 30 }), ticks: fc.integer({ min: -25, max: 25 }), kind: fc.constantFrom("limit", "limit", "limit", "market", "cancel", "modify"), ref: fc.nat(200) });
for (const [name, over] of [["T+2", {}], ["T+0", { settlement: SETTLEMENT.T0 }], ["short+leverage", { shortSelling: { enabled: true, maxShortToNav: 0.5, borrowRateAnnual: 0 }, leverage: { maxLeverage: 2, marginRateAnnual: 0 } }]] as const) {
  test(`PROPERTY (${name}): limits respected, book uncrossed, cash and shares conserved, buckets non-negative`, () => {
    let traded = 0;
    fc.assert(fc.property(fc.array(action, { minLength: 20, maxLength: 120, size: "max" }), fc.boolean(), (acts, auction) => {
      const { ex, L, trades } = market(over, 4, [20000], 5e7, 2000), orders = new Map<number, { price: number }>();
      if (auction) ex.mode = "auction";
      acts.forEach((x, i) => {
        ex.step = i; ex.day = Math.floor(i / 30); L.settle(ex.day, 13 * 3600);
        const side: Side = x.buy ? BUY : SELL, price = 20000 + x.ticks * 50;
        if (x.kind === "cancel") ex.cancel(x.ref);
        else { const o = x.kind === "modify" ? ex.modify(x.ref, x.lots * 100, price) : ex.submit(x.agent, 0, side, x.lots * 100, x.kind === "market" ? null : price); if (typeof o === "object") orders.set(o.id, { price: o.price }); }
        if (!auction) { const bb = ex.books[0].bids.bestPrice(), ba = ex.books[0].asks.bestPrice(); assert.ok(!(bb >= ba), "crossed book"); }
        assert.deepEqual(L.audit("leverage" in over), []);
      });
      if (auction) ex.uncross(0);
      traded += trades.length;
      for (const t of trades) { assert.ok(t.price <= orders.get(t.buyOrder)!.price && t.price >= orders.get(t.sellOrder)!.price); assert.notEqual(t.buyer, t.seller); }
      ex.cancelAll("END_OF_DAY"); L.settle(99, 0);
      assert.deepEqual(L.audit("leverage" in over), []);
      for (let a = 0; a < 4; a++) { assert.equal(L.reservedCash[a], 0); assert.equal(L.reservedShares[a], 0); assert.equal(L.receivableCash[a], 0); }
    }), { numRuns: 300, seed: 42 });
    assert.ok(traded > 1000, `property exercised only ${traded} trades`);
  });
}
