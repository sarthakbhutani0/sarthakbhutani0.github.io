import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bay, EAR, heightOf, LEARNERS, MODULE, roomIn, ROW, rowsFor, shapeOf, shelfSpot, stack, startsWith, topOf } from "../../src/components/cluster/layout.ts";
import { clusterOf, GUESTS, hostsOf } from "../../src/components/cluster/model.ts";
import { healthOf, homeless, schedule, type Host, type Placement, type Tenant } from "../../src/components/cluster/scheduler.ts";
import { AREAS } from "../../src/lib/areas.ts";
import { publicContent } from "../../src/lib/content/public.ts";
import type { Backup, Guest } from "../../src/lib/content/schema.ts";
import { fixture, IDS } from "../fixture.ts";

const live = (home: string, count: number): Tenant[] => Array.from({ length: count }, (_, i) => ({ id: `${home}-${i}`, home }));
const BOXES: Host[] = ["old", "middle", "new"].map((id) => ({ id, room: 8 }));
const ALL = BOXES.map(({ id }) => id);
/** The old server is full, the middle one has three free bays and the new one has six. */
const PODS = [...live("old", 8), ...live("middle", 5), ...live("new", 2)];

const run = (off: string[], now?: ReadonlyMap<string, Placement>) => schedule(PODS, BOXES, new Set(off), now);
const stuck = (placed: ReadonlyMap<string, Placement>) => [...placed].filter(([, place]) => !place.runs);

describe("a module", () => {
  it("runs at home while everything is up", () => {
    for (const pod of PODS) expect(run([]).get(pod.id)).toMatchObject({ box: pod.home, runs: true });
  });

  it("moves to the server with the most room when its own is unplugged, and nothing else moves", () => {
    const before = run([]);
    const after = run(["old"], before);
    const moved = [...after].filter(([id, place]) => place.box !== before.get(id)!.box);
    expect(moved.map(([id]) => id)).toEqual(live("old", 8).map((pod) => pod.id));
    // One at a time, each to whichever is emptiest by then: that fills the new one from 2 to 7 and the middle one from 5 to 8.
    expect(moved.filter(([, place]) => place.box === "new")).toHaveLength(5);
    expect(moved.filter(([, place]) => place.box === "middle")).toHaveLength(3);
  });

  it("stays in its dead server when the others have no room, and all of them stay when nothing is left", () => {
    const before = run([]);
    const crowded = run(["old", "new"], before);
    expect(stuck(crowded)).toHaveLength(7);
    for (const [id, place] of stuck(crowded)) expect(place).toEqual({ ...before.get(id)!, runs: false });
    for (const [id, place] of run(ALL, crowded)) expect(place).toEqual({ ...crowded.get(id)!, runs: false });
  });

  it("goes home when its server is back, even if something was borrowing the bay", () => {
    const home = run([], run(["old"], run(["new"], run(["old", "middle"]))));
    for (const pod of PODS) expect(home.get(pod.id)).toMatchObject({ box: pod.home, runs: true });
  });

  it("follows the rules whatever is unplugged, and whatever was unplugged before", () => {
    const every = [[], ["old"], ["middle"], ["new"], ["old", "middle"], ["old", "new"], ["middle", "new"], ALL];
    for (const first of every) {
      for (const second of every) {
        for (const third of every) {
          const placed = run(third, run(second, run(first)));
          const taken = [...placed.values()].map(({ box, seat }) => `${box} ${seat}`);
          expect(placed.size).toBe(PODS.length);
          expect(new Set(taken).size, "two modules in one bay").toBe(taken.length);
          for (const { box, seat, runs } of placed.values()) expect(runs === !third.includes(box) && seat >= 0 && seat < 8).toBe(true);
          for (const pod of PODS) if (!third.includes(pod.home)) expect(placed.get(pod.id)!.box).toBe(pod.home);
          const running = PODS.length - stuck(placed).length;
          const room = (BOXES.length - third.length) * 8;
          expect(stuck(placed).length === 0 || running === room, "stuck next to a free bay").toBe(true);
          expect(homeless(PODS.length, BOXES, new Set(third)), "what the text says").toBe(stuck(placed).length);
        }
      }
    }
  });
});

it("the rack is fine, in trouble or down", () => {
  expect([healthOf(6, 0), healthOf(6, 1), healthOf(6, 5), healthOf(6, 6)]).toEqual(["ok", "warn", "warn", "down"]);
});

describe("the servers", () => {
  it("are taller the longer the job was, up to three rows", () => {
    const rows = (from: string, to: string | null) => rowsFor(from, to, "2026-01-01");
    expect([rows("2025-11-01", null), rows("2023-03-01", "2025-12-01"), rows("2021-01-01", "2025-01-01"), rows("1990-01-01", null)]).toEqual([1, 2, 3, 3]);
  });

  it("keep a quarter of their bays free", () => {
    for (const rows of [1, 2, 3]) expect(startsWith(rows) / roomIn(rows)).toBe(0.75);
  });

  it("stand on top of each other without touching, the first one highest", () => {
    const rows = [1, 2, 3, 2, 1, 1];
    const bottoms = stack(rows);
    rows.forEach((count, i) => {
      const top = bottoms[i]! + heightOf(count);
      expect(top).toBeLessThan(i === 0 ? topOf(rows) : bottoms[i - 1]!);
    });
    expect(bottoms.at(-1)).toBeGreaterThan(0);
  });

  it("know their shape before anything is drawn", () => {
    // Measured on the screen, with six servers in it.
    expect(shapeOf([1, 2, 3, 2, 1, 1], true)).toBeCloseTo(1.105, 2);
    const taller = [[1, 1], [1, 3, 1], [1, 3, 2, 1, 1], [3, 3, 3, 3, 1]].map((rows) => shapeOf(rows, true));
    expect(taller.toSorted((a, b) => b - a)).toEqual(taller);
    expect(shapeOf([1, 3, 1], false), "nothing waiting on top").toBeLessThan(shapeOf([1, 3, 1], true) * 1.05);
  });

  it("have bays that fit a module, next to the name and never over each other", () => {
    for (const rows of [1, 2, 3]) {
      const bays = Array.from({ length: roomIn(rows) }, (_, i) => bay(rows, i));
      for (const [i, one] of bays.entries()) {
        expect(one.x - MODULE.width / 2).toBeGreaterThanOrEqual(-ROW.width / 2 + EAR.left);
        expect(one.x + MODULE.width / 2).toBeLessThanOrEqual(ROW.width / 2 - EAR.right);
        expect(one.y - MODULE.height / 2).toBeGreaterThan(0);
        expect(one.y + MODULE.height / 2).toBeLessThan(heightOf(rows));
        for (const other of bays.slice(i + 1)) expect(Math.abs(one.x - other.x) > MODULE.width || Math.abs(one.y - other.y) > MODULE.height).toBe(true);
      }
      const [first, spare] = [bays.slice(0, startsWith(rows)), bays.slice(startsWith(rows))];
      expect(spare.every(({ x }) => x === spare[0]!.x && x > Math.max(...first.map((one) => one.x))), "the free ones are in the last column").toBe(true);
      expect(new Set(spare.map(({ y }) => y)).size, "one in every row").toBe(rows);
      expect([...first].sort((a, b) => b.y - a.y || a.x - b.x), "from the top left").toEqual(first);
    }
    for (let i = 1; i < LEARNERS; i++) expect(shelfSpot(i, 5).x - shelfSpot(i - 1, 5).x).toBeGreaterThan(MODULE.width);
  });
});

describe("what's in the rack", () => {
  const seed = publicContent(JSON.parse(readFileSync("content/seed.json", "utf8")) as Backup, new Date("2026-12-29"));
  const { boxes, pods } = clusterOf({ version: "", ...seed });

  it("shows what a job was about and how wide it was", () => {
    for (const box of boxes.filter(({ id }) => id !== GUESTS)) {
      const own = pods.filter((pod) => pod.home === box.id);
      expect(own.length).toBeGreaterThanOrEqual(box.rows);
      expect(own.length).toBeLessThanOrEqual(startsWith(box.rows));
      const areaOf = (name: string) => seed.skill_groups.find((group) => group.skills.some((skill) => skill.name === name && skill.box === box.id))!.area;
      const areas = own.map((pod) => areaOf(pod.name));
      expect(areas[0], box.label).toBe(box.area);
      expect(new Set(areas).size, box.label).toBeGreaterThan(1);
    }
    expect(pods.filter((pod) => pod.home === null)).toHaveLength(Math.min(LEARNERS, AREAS.length));
  });

  it("survives the loss of any one server, as the text next to it says, whichever jobs are in it", () => {
    // Every choice of two jobs or more. A job with nothing next to it can't move anywhere.
    for (let choice = 0; choice < 1 << seed.experience.length; choice++) {
      const experience = seed.experience.filter((_, i) => choice & (1 << i));
      if (experience.length < 2) continue;
      const rack = clusterOf({ version: "", ...seed, experience });
      const tenants = rack.pods.filter((pod) => pod.home).length;
      for (const box of rack.boxes) expect(homeless(tenants, hostsOf(rack.boxes), new Set([box.id])), `${experience.map((job) => job.label)} without ${box.label}`).toBe(0);
    }
  });

  it("has a server for guests, and shows a visitor their own module once", () => {
    const content = publicContent(fixture(), new Date("2026-06-01"));
    const own = { ...content.guests[0]!, id: "own", name: "Grace", message: "Hi" } satisfies Guest;
    const names = (guest: Guest | null) => clusterOf({ version: "", ...content }, guest).pods.filter((pod) => pod.home === GUESTS).map((pod) => pod.name);
    expect(names(own)).toEqual(["Grace", ...names(null)]);
    expect(names({ ...own, id: IDS.guest })).toEqual(names(null));
  });
});
