import { describe, expect, it } from "vitest";
import { Pace } from "../../src/components/cluster/pace.ts";

/** What it said over a number of seconds in which every frame took this long. */
const after = (seconds: number, gap: number | (() => number)) => {
  const pace = new Pace();
  const said = new Set<string>();
  for (let time = 0; time < seconds; ) {
    const next = typeof gap === "number" ? gap : gap();
    time += next;
    said.add(pace.judge(next));
  }
  return [...said].filter((word) => word !== "fine");
};

describe("a device drawing the cluster", () => {
  it.each([
    ["a fast screen", 1 / 120],
    ["a normal screen", 1 / 60],
    ["a phone saving its battery", 1 / 30],
  ])("is left alone when it keeps up: %s", (_name, gap) => {
    expect(after(60, gap)).toEqual([]);
  });

  it("is asked for less when it stutters", () => {
    expect(after(3, 1 / 15)).toEqual(["less"]);
  });

  it("gets the picture instead when there's no hope, and soon", () => {
    expect(after(3, 0.6)).toEqual(["stop"]);
    const pace = new Pace();
    let frames = 0;
    while (pace.judge(0.6) === "fine") frames++;
    expect(frames).toBeLessThan(5);
  });

  it("is forgiven a hiccup, however long", () => {
    const pace = new Pace();
    const second = () => Array.from({ length: 60 }, () => pace.judge(1 / 60));
    for (let i = 0; i < 20; i++) expect([pace.judge(4), ...second()].every((word) => word === "fine")).toBe(true);
  });
});
