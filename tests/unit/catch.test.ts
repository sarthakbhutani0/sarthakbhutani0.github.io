import { describe, expect, it } from "vitest";
import { CatchGame, LIVES, MODULE, SEATS, type Faller } from "../../src/components/lost/game.ts";

/** The same numbers every time, so a test that fails keeps failing. */
function dice(seed = 7) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function start(width = 1200, height = 800) {
  const game = new CatchGame(["#2f6bff"], ["dns"], dice());
  game.resize(width, height);
  return game;
}

const faller = (game: CatchGame, more: Partial<Faller> = {}): Faller => ({
  id: 1000, kind: "module", x: game.x, y: game.landing - game.size, vx: 0, vy: 200, turn: 0, spin: 0, color: "#2f6bff", name: "dns", thrown: false, ...more,
});
const run = (game: CatchGame, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) game.step(1 / 60);
};

/** Plays by following the lowest module, with a hand that isn't perfect. */
function play(speed: number, width = 1200, height = 800, most = 600) {
  const game = start(width, height);
  while (!game.over && game.time < most) {
    const modules = game.fallers.filter((item) => item.kind === "module").sort((a, b) => b.y - a.y);
    const bomb = game.fallers.find((item) => item.kind === "bomb" && item.y > game.landing - height * 0.25);
    let goal = modules[0]?.x ?? game.x;
    if (bomb && Math.abs(bomb.x - goal) < game.boxWidth / 2 + game.size) goal = bomb.x + (goal >= bomb.x ? 1 : -1) * (game.boxWidth / 2 + game.size);
    const step = speed * width * (1 / 60);
    game.aim(game.target + Math.max(-step, Math.min(step, goal - game.target)));
    game.step(1 / 60);
  }
  return game;
}

describe("the game on the 404 page", () => {
  it("counts a module that lands on the server", () => {
    const game = start();
    game.fallers = [faller(game)];
    run(game, 0.5);
    expect(game.score).toBe(1);
    expect(game.lives).toBe(LIVES);
  });

  it("stacks them up, two next to each other", () => {
    const game = start();
    for (let n = 0; n < 3; n++) {
      expect(game.landing).toBeCloseTo(game.deck - Math.floor(n / 2) * game.size * MODULE.height);
      game.fallers = [faller(game, { id: 1000 + n })];
      run(game, 0.5);
    }
    expect(game.held).toHaveLength(3);
  });

  it("takes a life for one that lands next to it", () => {
    const game = start();
    game.fallers = [faller(game, { x: game.x + game.boxWidth })];
    run(game, 0.5);
    expect(game.score).toBe(0);
    expect(game.lives).toBe(LIVES - 1);
    expect(game.splats).toHaveLength(1);
  });

  it("ends after three", () => {
    const game = start();
    game.aim(0);
    game.fallers = [1, 2, 3].map((n) => faller(game, { id: 1000 + n, x: game.width - game.size * n }));
    run(game, 1);
    expect(game.over).toBe(true);
    const { time } = game;
    run(game, 1);
    expect(game.time).toBe(time);
  });

  it("puts a full server away and gives a life back", () => {
    const game = start();
    game.lives = 1;
    game.fallers = Array.from({ length: SEATS }, (_, n) => faller(game, { id: 1000 + n, y: game.deck - game.size - n }));
    run(game, 0.5);
    expect(game.boxes).toBe(1);
    expect(game.held).toHaveLength(0);
    expect(game.score).toBe(SEATS);
    expect(game.lives).toBe(2);
  });

  it("throws everything off when a fork bomb is caught, and dropping those costs no life", () => {
    const game = start();
    game.held = Array.from({ length: 5 }, () => ({ color: "#2f6bff", name: "dns", age: 1 }));
    game.fallers = [faller(game, { kind: "bomb" })];
    run(game, 0.2);
    expect(game.score).toBe(0);
    expect(game.fallers.filter((item) => item.thrown)).toHaveLength(5);
    expect(game.fallers.every((item) => !item.thrown || item.vy < 0)).toBe(true);
    game.fallers = game.fallers.filter((item) => item.thrown).map((item) => ({ ...item, x: 30, vx: 0 }));
    game.aim(game.width);
    game.x = game.target;
    run(game, 0.9);
    expect(game.lives).toBe(LIVES);
  });

  it("lets a bomb that's left alone go by", () => {
    const game = start();
    game.fallers = [faller(game, { kind: "bomb", x: game.x + game.boxWidth })];
    run(game, 0.5);
    expect(game.lives).toBe(LIVES);
  });

  it("keeps everything on the screen, at any size", () => {
    for (const [width, height] of [[360, 640], [1920, 1000]] as const) {
      const game = play(1.2, width, height, 60);
      for (const item of game.fallers) {
        expect(item.x).toBeGreaterThanOrEqual((game.size * MODULE.width) / 2);
        expect(item.x).toBeLessThanOrEqual(width - (game.size * MODULE.width) / 2);
      }
      expect(game.x).toBeGreaterThanOrEqual(game.boxWidth / 2 - 1);
      expect(game.x).toBeLessThanOrEqual(width - game.boxWidth / 2 + 1);
    }
  });

  it("is easy at first, and gets hard for everyone", () => {
    const [slow, quick] = [play(0.35), play(1.6)];
    expect(slow.time).toBeGreaterThan(15);
    expect(quick.score).toBeGreaterThan(slow.score);
    expect(quick.score).toBeGreaterThan(30);
  });
});
