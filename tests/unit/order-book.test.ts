import { describe, expect, it } from "vitest";
import { OrderBook, SimpleOrderBook, type Trade } from "../../src/labs/order-book/engine.ts";
import { makeOrders, randomFrom, time } from "../../src/labs/order-book/race.ts";

describe("the order book", () => {
  it("serves the best price first, then whoever came first", () => {
    const book = new OrderBook(100);
    const late = book.limit("sell", 51, 5);
    const first = book.limit("sell", 50, 5);
    const second = book.limit("sell", 50, 5);
    const trades: Trade[] = [];
    expect(book.limit("buy", 51, 12, (t) => trades.push(t))).toBe(-1);
    expect(trades.map(({ price, size, maker }) => [price, size, maker])).toEqual([[50, 5, first], [50, 5, second], [51, 2, late]]);
    expect(book.queue(51)).toEqual([{ id: late, size: 3 }]);
    expect([book.bid, book.ask]).toEqual([null, 51]);
  });

  it("waits with what couldn't be traded", () => {
    const book = new OrderBook(100);
    book.limit("sell", 50, 3);
    const id = book.limit("buy", 52, 10);
    expect(book.queue(52)).toEqual([{ id, size: 7 }]);
    expect([book.bid, book.ask]).toEqual([52, null]);
  });

  it("lets an order leave the middle of the queue, once", () => {
    const book = new OrderBook(100);
    const [a, b, c] = [1, 2, 3].map((size) => book.limit("buy", 40, size));
    expect(book.cancel(b!)).toBe(true);
    expect(book.cancel(b!)).toBe(false);
    expect(book.queue(40).map((o) => o.id)).toEqual([a, c]);
    expect(book.depth(40)).toBe(4);
    // The slot is used again, but the old number doesn't point at the new order.
    const d = book.limit("buy", 41, 9);
    expect(book.cancel(b!)).toBe(false);
    expect(book.queue(41)).toEqual([{ id: d, size: 9 }]);
  });

  it("says how much of a market order couldn't be filled", () => {
    const book = new OrderBook(100);
    book.limit("buy", 10, 4);
    expect(book.market("sell", 6)).toBe(2);
    expect(book.bid).toBeNull();
  });

  it("refuses prices off the board, and orders when it is full", () => {
    const book = new OrderBook(8, 2);
    expect(book.limit("buy", 8, 1)).toBe(-1);
    expect(book.limit("buy", -1, 1)).toBe(-1);
    book.limit("buy", 1, 1);
    book.limit("buy", 1, 1);
    expect(book.limit("buy", 1, 1)).toBe(-1);
    expect(book.depth(1)).toBe(2);
  });

  it("agrees with the simple version on 60,000 random orders, trade by trade", () => {
    for (const [seed, levels] of [[1, 1024], [2, 40], [3, 3000]] as const) {
      const random = randomFrom(seed);
      const fast = new OrderBook(levels);
      const simple = new SimpleOrderBook();
      const ids: [number, number][] = [];
      for (let i = 0; i < 20_000; i++) {
        if (random() < 0.35 && ids.length) {
          const [a, b] = ids[Math.floor(random() * ids.length)]!;
          expect(fast.cancel(a)).toBe(simple.cancel(b));
        } else {
          const side = random() < 0.5 ? "buy" : "sell";
          // Mostly near the middle, sometimes far away, to exercise both kinds of search.
          const price = Math.floor(random() < 0.9 ? levels / 2 + (random() - 0.5) * 30 : random() * levels);
          const size = 1 + Math.floor(random() * 20);
          const [seen, expected]: [Trade[], Trade[]] = [[], []];
          const a = fast.limit(side, price, size, (t) => seen.push(t));
          const b = simple.limit(side, price, size, (t) => expected.push(t));
          expect(seen.map((t) => [t.price, t.size])).toEqual(expected.map((t) => [t.price, t.size]));
          expect(a === -1).toBe(b === -1);
          if (a !== -1) ids.push([a, b]);
        }
        if (fast.bid !== simple.bid || fast.ask !== simple.ask) throw new Error(`Different best prices after ${i} orders`);
      }
    }
  });

  it("is timed in batches", () => {
    let now = 0;
    const result = time(new OrderBook(), makeOrders(1000, 1024), 100, () => (now += 1));
    expect(result.batches).toHaveLength(10);
    expect(result.middle).toBe(10_000);
    expect(result.rate).toBeCloseTo(1000 / 0.011, -3);
  });
});
