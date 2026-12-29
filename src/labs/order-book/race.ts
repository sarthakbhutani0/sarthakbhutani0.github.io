/**
 * Times both order books on the visitor's own machine. The orders are made before the clock
 * starts, so only the matching is measured.
 */
import { OrderBook, SimpleOrderBook, type Side } from "./engine.ts";

export interface Result {
  /** Orders handled per second. */
  rate: number;
  /** Nanoseconds per order: the middle, the slowest 1 in 100, and the worst. Averages over a batch. */
  middle: number;
  slow: number;
  worst: number;
  /** Every batch's nanoseconds per order, for the chart. */
  batches: number[];
}

/** A small, repeatable random number generator, so both books get exactly the same orders. */
export function randomFrom(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Orders {
  /** 0 buys, 1 sells, 2 cancels an earlier order. */
  kind: Uint8Array;
  price: Int16Array;
  size: Int16Array;
}

/** Orders around a price that drifts. Roughly four in ten are cancellations; real markets see far more. */
export function makeOrders(count: number, levels: number, seed = 7): Orders {
  const random = randomFrom(seed);
  const orders = { kind: new Uint8Array(count), price: new Int16Array(count), size: new Int16Array(count) };
  let middle = levels / 2;
  for (let i = 0; i < count; i++) {
    middle = Math.min(levels * 0.75, Math.max(levels * 0.25, middle + (random() - 0.5) * 0.8));
    const dice = random();
    orders.kind[i] = dice < 0.4 && i > 100 ? 2 : random() < 0.5 ? 0 : 1;
    const away = Math.floor(-Math.log(1 - random()) * 6) - 2;
    orders.price[i] = Math.round(middle + (orders.kind[i] === 0 ? -away : away));
    orders.size[i] = 1 + Math.floor(random() * 9);
  }
  return orders;
}

interface Book {
  limit(side: Side, price: number, size: number): number;
  cancel(id: number): boolean;
}

export function time(book: Book, orders: Orders, batch: number, clock: () => number): Result {
  const count = orders.kind.length;
  // Where recent orders went, so cancellations have something to cancel.
  const recent = new Float64Array(256).fill(-1);
  const batches: number[] = [];
  const start = clock();
  let from = start;
  for (let i = 0; i < count; i++) {
    const kind = orders.kind[i]!;
    if (kind === 2) book.cancel(recent[(i * 31) & 255]!);
    else recent[i & 255] = book.limit(kind === 0 ? "buy" : "sell", orders.price[i]!, orders.size[i]!);
    if ((i + 1) % batch === 0) {
      const now = clock();
      batches.push(((now - from) * 1e6) / batch);
      from = now;
    }
  }
  const seconds = (clock() - start) / 1000;
  const sorted = [...batches].sort((a, b) => a - b);
  const at = (share: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0;
  return { rate: count / seconds, middle: at(0.5), slow: at(0.99), worst: sorted.at(-1) ?? 0, batches };
}

const LEVELS = 1024;

export function race(clock: () => number = () => performance.now()): { fast: Result; simple: Result } {
  // Browsers round their clocks, so a batch has to last a few milliseconds to be measured fairly.
  time(new OrderBook(LEVELS), makeOrders(200_000, LEVELS, 1), 20_000, clock);
  const fast = time(new OrderBook(LEVELS), makeOrders(3_000_000, LEVELS), 20_000, clock);
  const simple = time(new SimpleOrderBook(), makeOrders(60_000, LEVELS), 400, clock);
  return { fast, simple };
}
