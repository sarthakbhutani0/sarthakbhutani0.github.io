/**
 * The rules of the game on the 404 page: modules fall, you catch them with a server, and they
 * stack up on it. Every eight fill one, a fork bomb throws the current ones back into the air, and
 * three dropped modules end it. Nothing is drawn in here, so the rules can be tested without a screen.
 */
export interface Faller {
  id: number;
  kind: "module" | "bomb";
  x: number;
  y: number;
  /** Pixels a second. */
  vx: number;
  vy: number;
  turn: number;
  spin: number;
  color: string;
  name: string;
  /** Was thrown off the server by a bomb. Dropping it costs the point, but no life. */
  thrown: boolean;
}

export interface Splat {
  x: number;
  color: string;
  name: string;
  age: number;
  bomb: boolean;
}

export interface Held {
  color: string;
  name: string;
  /** Seconds since it landed, for the bounce. */
  age: number;
}

/** How many fill a server, and how many of them lie next to each other. */
export const SEATS = 8;
const SIDE_BY_SIDE = 2;
/** A module, measured in the size of the game. */
export const MODULE = { width: 1.96, height: 0.74 };
export const LIVES = 3;
const SPLAT_SECONDS = 1.1;

export class CatchGame {
  width = 0;
  height = 0;
  /** Everything is measured in this. It follows the size of the screen. */
  size = 40;
  /** The middle of the server, and where the player wants it. */
  x = 0;
  target = 0;
  fallers: Faller[] = [];
  held: Held[] = [];
  splats: Splat[] = [];
  /** Servers filled so far. */
  boxes = 0;
  lives = LIVES;
  time = 0;
  shake = 0;
  #next = 0;
  #count = 0;
  readonly #colors: string[];
  readonly #names: string[];
  readonly #random: () => number;

  constructor(colors: string[], names: string[], random: () => number = Math.random) {
    this.#colors = colors;
    this.#names = names;
    this.#random = random;
  }

  get score() {
    return this.boxes * SEATS + this.held.length;
  }
  get over() {
    return this.lives <= 0;
  }
  get boxWidth() {
    return this.size * 4.4;
  }
  /** The top of the server. */
  get deck() {
    return this.height - this.size * 1.75;
  }
  /** The height at which the next module lands: on the server, or on the ones that are already there. */
  get landing() {
    return this.deck - Math.floor(this.held.length / SIDE_BY_SIDE) * this.size * MODULE.height;
  }

  resize(width: number, height: number) {
    const share = this.width ? this.x / this.width : 0.5;
    this.width = width;
    this.height = height;
    this.size = Math.max(30, Math.min(52, width * 0.045));
    this.x = this.target = share * width;
  }

  aim(x: number) {
    this.target = Math.max(this.boxWidth / 2, Math.min(this.width - this.boxWidth / 2, x));
  }

  /** How hard it is by now: 0 at the start, close to 1 after a minute and a half. */
  get heat() {
    return 1 - Math.exp(-this.time / 45);
  }

  step(dt: number) {
    if (this.over) return;
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt);
    this.x += (this.target - this.x) * (1 - Math.exp(-dt * 24));
    for (const held of this.held) held.age += dt;
    for (const splat of this.splats) splat.age += dt;
    this.splats = this.splats.filter((splat) => splat.age < SPLAT_SECONDS);

    this.#next -= dt;
    if (this.#next <= 0) {
      this.#drop();
      this.#next = 1.25 - 0.8 * this.heat;
    }

    const gravity = this.height * 1.1;
    const fastest = this.height * (0.3 + 0.5 * this.heat);
    const half = (this.size * MODULE.height) / 2;
    const still: Faller[] = [];
    for (const faller of this.fallers) {
      const before = faller.y + half;
      faller.vy = Math.min(faller.vy + gravity * dt, fastest);
      faller.x += faller.vx * dt;
      faller.y += faller.vy * dt;
      faller.turn += faller.spin * dt;
      const edge = (this.size * MODULE.width) / 2;
      if (faller.x < edge || faller.x > this.width - edge) {
        faller.vx = -faller.vx;
        faller.x = Math.max(edge, Math.min(this.width - edge, faller.x));
      }
      const after = faller.y + half;
      const { landing } = this;
      // Two can come down so close together that the first one raises the stack past the second. That one counts too.
      const landed = faller.vy > 0 && before <= this.deck && after >= landing && Math.abs(faller.x - this.x) < this.boxWidth / 2 + this.size * 0.3;
      if (landed) this.#catch(faller, still);
      else if (after >= this.height) this.#lose(faller);
      else still.push(faller);
    }
    this.fallers = still;
  }

  #drop() {
    const random = this.#random;
    const bomb = this.score >= 6 && random() < 0.14 && !this.fallers.some((faller) => faller.kind === "bomb");
    this.fallers.push({
      id: this.#count++,
      kind: bomb ? "bomb" : "module",
      x: this.size + random() * (this.width - 2 * this.size),
      y: -this.size,
      vx: (random() - 0.5) * this.size * (1 + 2 * this.heat),
      vy: 0,
      turn: (random() - 0.5) * 0.5,
      spin: (random() - 0.5) * 0.9,
      color: this.#colors[Math.floor(random() * this.#colors.length)]!,
      name: this.#names[Math.floor(random() * this.#names.length)]!,
      thrown: false,
    });
  }

  #catch(faller: Faller, still: Faller[]) {
    if (faller.kind === "bomb") {
      // :(){ :|:& };: starts copies of itself until nothing else has room.
      this.shake = 0.5;
      this.held.forEach((held, seat) => {
        still.push({
          id: this.#count++, kind: "module", x: this.x + seatAt(seat, this.size).x, y: this.deck - seatAt(seat, this.size).up,
          vx: (seat - (SEATS - 1) / 2) * this.size * (0.7 + this.#random()), vy: -this.height * (0.75 + 0.3 * this.#random()),
          turn: 0, spin: (this.#random() - 0.5) * 9, color: held.color, name: held.name, thrown: true,
        });
      });
      this.held = [];
      return;
    }
    this.held.push({ color: faller.color, name: faller.name, age: 0 });
    if (this.held.length === SEATS) {
      this.held = [];
      this.boxes++;
      this.lives = Math.min(LIVES, this.lives + 1);
    }
  }

  #lose(faller: Faller) {
    this.splats.push({ x: faller.x, color: faller.color, name: faller.name, age: 0, bomb: faller.kind === "bomb" });
    if (faller.kind === "module" && !faller.thrown) this.lives--;
  }
}

/** The middle of a place in the stack: how far from the middle of the server, and how far above it. */
export const seatAt = (seat: number, size: number) => ({
  x: ((seat % SIDE_BY_SIDE) - (SIDE_BY_SIDE - 1) / 2) * size * (MODULE.width + 0.08),
  up: (Math.floor(seat / SIDE_BY_SIDE) + 0.5) * size * MODULE.height,
});
