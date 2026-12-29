/**
 * A working limit order book, the thing at the heart of every stock exchange. Best price
 * first, and at the same price whoever came first is served first.
 *
 * Built the way fast ones are: everything lives in arrays made up front, so matching never
 * asks for memory, and a bitmap finds the next price with one instruction instead of a search.
 */
export type Side = "buy" | "sell";

export interface Trade {
  price: number;
  size: number;
  /** The order that was waiting. */
  maker: number;
  taker: number;
}

const NONE = -1;

export class OrderBook {
  readonly levels: number;
  readonly #size: Int32Array;
  readonly #price: Int32Array;
  readonly #next: Int32Array;
  readonly #previous: Int32Array;
  readonly #id: Float64Array;
  readonly #first: Int32Array;
  readonly #last: Int32Array;
  readonly #depth: Int32Array;
  /** One bit per price that has someone waiting, and one bit per word of those that isn't empty. */
  readonly #bits: Uint32Array;
  readonly #words: Uint32Array;
  readonly #free: Int32Array;
  #freeCount: number;
  #bid = NONE;
  #ask: number;
  #made = 0;
  /** An order's slot is its number modulo this. */
  readonly #capacity: number;

  constructor(levels = 1024, capacity = 1 << 16) {
    this.levels = levels;
    this.#capacity = capacity;
    this.#size = new Int32Array(capacity);
    this.#price = new Int32Array(capacity);
    this.#next = new Int32Array(capacity);
    this.#previous = new Int32Array(capacity);
    this.#id = new Float64Array(capacity).fill(NONE);
    this.#first = new Int32Array(levels).fill(NONE);
    this.#last = new Int32Array(levels).fill(NONE);
    this.#depth = new Int32Array(levels);
    this.#bits = new Uint32Array(Math.ceil(levels / 32));
    this.#words = new Uint32Array(Math.ceil(this.#bits.length / 32));
    this.#free = Int32Array.from({ length: capacity }, (_, i) => capacity - 1 - i);
    this.#freeCount = capacity;
    this.#ask = levels;
  }

  /** The highest price anyone will pay, or null. */
  get bid(): number | null {
    return this.#bid === NONE ? null : this.#bid;
  }

  /** The lowest price anyone will take, or null. */
  get ask(): number | null {
    return this.#ask === this.levels ? null : this.#ask;
  }

  depth = (price: number) => this.#depth[price] ?? 0;

  /** Orders waiting at a price, first in line first. */
  queue(price: number): { id: number; size: number }[] {
    const waiting = [];
    for (let slot = this.#first[price] ?? NONE; slot !== NONE; slot = this.#next[slot]!) waiting.push({ id: this.#id[slot]!, size: this.#size[slot]! });
    return waiting;
  }

  /**
   * Trades with anyone who is waiting at this price or better, then waits with the rest.
   * Returns the order's number, or -1 when nothing is left waiting.
   */
  limit(side: Side, price: number, size: number, onTrade?: (trade: Trade) => void): number {
    if (price < 0 || price >= this.levels || size <= 0) return NONE;
    // The slot is taken first, because the order's number says which one it is, and trading
    // hands other slots back.
    const slot = this.#freeCount > 0 ? this.#free[--this.#freeCount]! : NONE;
    const id = this.#number(slot);
    const left = this.#take(id, size, price, side === "buy", onTrade);
    if (slot === NONE) return NONE;
    if (left === 0) {
      this.#free[this.#freeCount++] = slot;
      return NONE;
    }
    this.#rest(slot, id, side, price, left);
    return id;
  }

  /** Trades at whatever prices there are. Returns how much couldn't be filled. */
  market(side: Side, size: number, onTrade?: (trade: Trade) => void): number {
    return this.#take(this.#number(NONE), size, side === "buy" ? this.levels - 1 : 0, side === "buy", onTrade);
  }

  /** Leaves the queue. Returns false if the order has already gone. */
  cancel(id: number): boolean {
    const slot = id % this.#capacity;
    if (id < 0 || this.#id[slot] !== id) return false;
    this.#remove(slot);
    return true;
  }

  /** Never the same twice, and the slot can be read back from it. */
  #number = (slot: number) => ++this.#made * this.#capacity + Math.max(slot, 0);

  #take(taker: number, size: number, limit: number, buying: boolean, onTrade?: (trade: Trade) => void): number {
    while (size > 0) {
      const price = buying ? this.#ask : this.#bid;
      if (buying ? price > limit || price === this.levels : price < limit || price === NONE) break;
      const slot = this.#first[price]!;
      const waiting = this.#size[slot]!;
      const traded = waiting < size ? waiting : size;
      size -= traded;
      onTrade?.({ price, size: traded, maker: this.#id[slot]!, taker });
      if (traded === waiting) {
        this.#remove(slot);
      } else {
        this.#size[slot] = waiting - traded;
        this.#depth[price]! -= traded;
      }
    }
    return size;
  }

  #rest(slot: number, id: number, side: Side, price: number, size: number) {
    this.#id[slot] = id;
    this.#size[slot] = size;
    this.#price[slot] = price;
    this.#next[slot] = NONE;
    const last = this.#last[price]!;
    this.#previous[slot] = last;
    if (last === NONE) {
      this.#first[price] = slot;
      this.#bits[price >>> 5]! |= 1 << (price & 31);
      this.#words[price >>> 10]! |= 1 << ((price >>> 5) & 31);
    } else {
      this.#next[last] = slot;
    }
    this.#last[price] = slot;
    this.#depth[price]! += size;
    if (side === "buy") {
      if (price > this.#bid) this.#bid = price;
    } else if (price < this.#ask) {
      this.#ask = price;
    }
  }

  #remove(slot: number) {
    const price = this.#price[slot]!;
    const before = this.#previous[slot]!;
    const after = this.#next[slot]!;
    if (before === NONE) this.#first[price] = after;
    else this.#next[before] = after;
    if (after === NONE) this.#last[price] = before;
    else this.#previous[after] = before;
    this.#depth[price]! -= this.#size[slot]!;
    this.#id[slot] = NONE;
    this.#free[this.#freeCount++] = slot;
    if (this.#first[price] !== NONE) return;

    const word = price >>> 5;
    this.#bits[word]! &= ~(1 << (price & 31));
    if (this.#bits[word] === 0) this.#words[word >>> 5]! &= ~(1 << (word & 31));
    if (price === this.#bid) this.#bid = this.#below(price);
    else if (price === this.#ask) this.#ask = this.#above(price);
  }

  /** The next price down with someone waiting. */
  #below(price: number): number {
    let word = price >>> 5;
    const here = this.#bits[word]! & ((1 << (price & 31)) - 1);
    if (here) return (word << 5) + 31 - Math.clz32(here);
    let group = word >>> 5;
    let words = this.#words[group]! & ((1 << (word & 31)) - 1);
    while (!words) {
      if (--group < 0) return NONE;
      words = this.#words[group]!;
    }
    word = (group << 5) + 31 - Math.clz32(words);
    return (word << 5) + 31 - Math.clz32(this.#bits[word]!);
  }

  /** The next price up with someone waiting. */
  #above(price: number): number {
    let word = price >>> 5;
    const here = this.#bits[word]! & ~((2 << (price & 31)) - 1);
    if ((price & 31) !== 31 && here) return (word << 5) + lowest(here);
    let group = word >>> 5;
    let words = (word & 31) === 31 ? 0 : this.#words[group]! & ~((2 << (word & 31)) - 1);
    while (!words) {
      if (++group >= this.#words.length) return this.levels;
      words = this.#words[group]!;
    }
    word = (group << 5) + lowest(words);
    return (word << 5) + lowest(this.#bits[word]!);
  }
}

const lowest = (bits: number) => 31 - Math.clz32(bits & -bits);

/**
 * The version most people would write first: a sorted list of objects. Same answers, and the
 * benchmark shows what the difference costs.
 */
export class SimpleOrderBook {
  #buys: { id: number; price: number; size: number }[] = [];
  #sells: { id: number; price: number; size: number }[] = [];
  #made = 0;

  limit(side: Side, price: number, size: number, onTrade?: (trade: Trade) => void): number {
    const id = ++this.#made;
    const others = side === "buy" ? this.#sells : this.#buys;
    while (size > 0 && others.length && (side === "buy" ? others[0]!.price <= price : others[0]!.price >= price)) {
      const maker = others[0]!;
      const traded = Math.min(maker.size, size);
      maker.size -= traded;
      size -= traded;
      onTrade?.({ price: maker.price, size: traded, maker: maker.id, taker: id });
      if (maker.size === 0) others.shift();
    }
    if (size === 0) return NONE;
    const own = side === "buy" ? this.#buys : this.#sells;
    own.push({ id, price, size });
    own.sort((a, b) => (side === "buy" ? b.price - a.price : a.price - b.price));
    return id;
  }

  cancel(id: number): boolean {
    for (const side of [this.#buys, this.#sells]) {
      const place = side.findIndex((order) => order.id === id);
      if (place !== -1) {
        side.splice(place, 1);
        return true;
      }
    }
    return false;
  }

  get bid(): number | null {
    return this.#buys[0]?.price ?? null;
  }

  get ask(): number | null {
    return this.#sells[0]?.price ?? null;
  }
}
