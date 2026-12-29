/**
 * A small pretend market around the real order book, for the page to show and to play in.
 * Prices are whole cents from a base, because money and fractions don't mix.
 */
import { OrderBook, type Side, type Trade } from "./engine.ts";
import { randomFrom } from "./race.ts";

const LEVELS = 256;
const START = LEVELS / 2;
const ROWS = 11;

/** "100.02" */
export const priceTag = (price: number) => (100 + (price - START) / 100).toFixed(2);

export interface Waiting {
  id: number;
  size: number;
  own: boolean;
}

export interface Row {
  price: number;
  buys: Waiting[];
  sells: Waiting[];
}

export interface Deal {
  id: number;
  price: number;
  size: number;
  /** What the visitor did in it, if they were part of it. */
  own: "bought" | "sold" | null;
}

export interface OwnOrder {
  id: number;
  side: Side;
  price: number;
  size: number;
  /** Orders that go first at the same price. */
  ahead: number;
}

export interface View {
  /** Highest price first. */
  rows: Row[];
  bid: number | null;
  ask: number | null;
  deals: Deal[];
  own: OwnOrder[];
  /** Shares the visitor holds. Below zero means they sold some they still have to buy back. */
  shares: number;
  /** Cents the visitor would be up or down if they closed everything at the best price now. */
  profit: number;
}

export class Market {
  readonly #book = new OrderBook(LEVELS, 4096);
  readonly #random: () => number;
  readonly #own = new Map<number, { side: Side; price: number; size: number }>();
  readonly #listeners = new Set<() => void>();
  /** Orders of the pretend traders, some of which are long gone. */
  #crowd: number[] = [];
  #deals: Deal[] = [];
  #made = 0;
  #steps = 0;
  #last = START;
  #centre = START;
  #shares = 0;
  #cash = 0;
  #view: View;

  constructor(seed = 11) {
    this.#random = randomFrom(seed);
    for (let i = 0; i < 46; i++) this.#join(i % 2 === 0 ? "buy" : "sell", 1);
    this.#view = this.#look();
  }

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };

  view = () => this.#view;

  /** The visitor waits in line at a price, after trading with whoever already accepts it. */
  place(side: Side, price: number, size: number) {
    let left = size;
    const id = this.#book.limit(side, price, size, (trade) => {
      left -= trade.size;
      this.#record(trade, side);
    });
    if (id !== -1) this.#own.set(id, { side, price, size: left });
    this.#changed();
  }

  /** The visitor trades right now, at whatever price there is. */
  take(side: Side, size: number) {
    this.#book.market(side, size, (trade) => this.#record(trade, side));
    this.#changed();
  }

  cancel(id: number) {
    if (this.#book.cancel(id)) this.#own.delete(id);
    this.#changed();
  }

  /** One thing happens: somebody joins a queue, leaves one, or can't wait any longer. */
  step() {
    this.#steps++;
    const { bid, ask } = this.#book;
    // The mood swings slowly, and pulls back when the price has wandered far.
    const mood = 0.5 + Math.sin(this.#steps / 45) * 0.09 - (this.#last - START) / 400;
    const side: Side = this.#random() < mood ? "buy" : "sell";
    const dice = this.#random();
    if (bid === null || ask === null || this.#crowd.length < 34 || dice > 0.56) this.#join(side);
    else if (dice < 0.3) this.#book.market(side, 1 + Math.floor(this.#random() * 7), (trade) => this.#record(trade));
    else this.#leave();
    this.#changed();
  }

  #join(side: Side, gap = 0) {
    const { bid, ask } = this.#book;
    const buying = side === "buy";
    const best = (buying ? bid : ask) ?? (buying ? (ask ?? START + 1) - 1 : (bid ?? START - 1) + 1);
    // Most people queue close to the best price. Now and then somebody offers a better one.
    const away = Math.floor(-Math.log(1 - this.#random()) * 1.9) - (gap ? 0 : this.#random() < 0.3 ? 1 : 0);
    const wanted = buying ? best - away : best + away;
    // Joining a queue, not trading: never at a price the other side already accepts.
    const price = buying ? Math.min(wanted, (ask ?? LEVELS) - 1) : Math.max(wanted, (bid ?? 0) + 1);
    const id = this.#book.limit(side, Math.min(LEVELS - 2, Math.max(1, price)), 1 + Math.floor(this.#random() * 9));
    if (id !== -1) this.#crowd.push(id);
  }

  #leave() {
    const place = Math.floor(this.#random() * this.#crowd.length);
    const [id] = this.#crowd.splice(place, 1);
    if (id !== undefined) this.#book.cancel(id);
  }

  /** `taker` is the visitor's side when they were the one who couldn't wait. */
  #record(trade: Trade, taker?: Side) {
    const maker = this.#own.get(trade.maker);
    if (taker) this.#settle(taker, trade);
    if (maker) {
      this.#settle(maker.side, trade);
      maker.size -= trade.size;
      if (maker.size === 0) this.#own.delete(trade.maker);
    }
    const side = taker ?? maker?.side;
    this.#last = trade.price;
    this.#deals = [{ id: ++this.#made, price: trade.price, size: trade.size, own: side ? (side === "buy" ? "bought" : "sold") : null } as Deal, ...this.#deals].slice(0, 8);
  }

  #settle(side: Side, { price, size }: Trade) {
    const direction = side === "buy" ? 1 : -1;
    this.#shares += direction * size;
    this.#cash -= direction * size * (price - START);
  }

  #changed() {
    this.#view = this.#look();
    for (const listener of this.#listeners) listener();
  }

  #look(): View {
    const { bid, ask } = this.#book;
    const middle = ((bid ?? this.#last) + (ask ?? this.#last)) / 2;
    // The window follows the price, but not every twitch of it.
    if (Math.abs(middle - this.#centre) > 2) this.#centre += Math.sign(middle - this.#centre);

    const rows: Row[] = [];
    for (let i = 0; i < ROWS; i++) {
      const price = this.#centre + Math.floor(ROWS / 2) - i;
      const queue = this.#book.queue(price).map((order) => ({ ...order, own: this.#own.has(order.id) }));
      const buying = bid !== null && price <= bid;
      rows.push({ price, buys: buying ? queue : [], sells: buying ? [] : queue });
    }
    const own = [...this.#own].map(([id, order]) => ({ id, ...order, ahead: this.#book.queue(order.price).findIndex((other) => other.id === id) }));
    const close = (this.#shares > 0 ? bid : ask) ?? this.#last;
    return { rows, bid, ask, deals: this.#deals, own, shares: this.#shares, profit: Math.round(this.#cash + this.#shares * (close - START)) };
  }
}
