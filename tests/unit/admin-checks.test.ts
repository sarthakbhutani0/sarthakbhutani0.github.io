import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findingsIn } from "../../src/admin/checks.ts";
import { COLLECTION_NAMES, type CollectionName, type Row } from "../../src/admin/collections.ts";
import { diffLines, linesOf, onlyChanges } from "../../src/admin/diff.ts";
import { isIdle, setKeep } from "../../src/admin/idle.ts";
import { problemsIn } from "../../src/labs/on-call/check.ts";
import { fixture, IDS } from "../fixture.ts";

describe("comparing two versions", () => {
  const words = (text: string) => text.split(" ");
  const draw = (before: string, after: string) => diffLines(words(before), words(after)).map(({ kind, text }) => `${{ same: "", gone: "-", new: "+" }[kind]}${text}`).join(" ");

  it("marks what went and what came", () => {
    expect(draw("a b c", "a b c")).toBe("a b c");
    expect(draw("a b c d", "a x c d e")).toBe("a -b +x c d +e");
    expect(draw("a a b", "a b")).toBe("a -a b");
    expect(diffLines([], ["new"])).toEqual([{ kind: "new", text: "new" }]);
  });

  it("can always be read back into both versions", () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 300; round++) {
      const make = () => Array.from({ length: random(9) }, () => "abc"[random(3)]!);
      const [before, after] = [make(), make()];
      const lines = diffLines(before, after);
      expect(lines.filter((line) => line.kind !== "new").map((line) => line.text)).toEqual(before);
      expect(lines.filter((line) => line.kind !== "gone").map((line) => line.text)).toEqual(after);
    }
  });

  it("gives up on finding the best match in enormous texts, but never loses a line", () => {
    const long = (name: string) => Array.from({ length: 1600 }, (_, i) => `${name}${i}`);
    expect(diffLines(["same", ...long("a")], ["same", ...long("b")])).toHaveLength(3201);
  });

  it("leaves out what didn't change, apart from the lines next to it", () => {
    const before = ["1", "2", "3", "4", "5", "6", "7"];
    expect(onlyChanges(diffLines(before, before.with(3, "four")))).toEqual([
      { kind: "gap", lines: 2 },
      { kind: "same", text: "3" },
      { kind: "gone", text: "4" },
      { kind: "new", text: "four" },
      { kind: "same", text: "5" },
      { kind: "gap", lines: 2 },
    ]);
  });

  it("turns any kind of field into lines", () => {
    expect(linesOf(null)).toEqual([]);
    expect(linesOf(true)).toEqual(["On"]);
    expect(linesOf(["one", "two"])).toEqual(["one", "two"]);
    expect(linesOf([{ id: IDS.box, name: "Hammer", level: "work", area: "ai", note: "" }])).toEqual(["Hammer, work"]);
  });
});

describe("what a visitor would trip over", () => {
  const TODAY = "2026-06-01";
  /** The made-up site with something about it changed. */
  const look = (change: (rows: Record<CollectionName, Row[]>) => void = () => {}) => {
    const { settings, ...lists } = fixture();
    const rows = Object.fromEntries(COLLECTION_NAMES.map((name) => [name, lists[name] as unknown as Row[]])) as Record<CollectionName, Row[]>;
    change(rows);
    return findingsIn(rows, settings, TODAY).map(({ text, href }) => ({ text, href }));
  };
  const withBody = (body: string) => look((rows) => (rows.posts[0]!.body = body)).map(({ text }) => text);

  it("has nothing to say about a site that's fine", () => {
    expect(look()).toEqual([]);
    expect(withBody("[here](/blog/live-note/) [here](/about-this/#part) [mail](mailto:a@example.com) [away](https://example.com) [file](/resume.pdf)")).toEqual([]);
  });

  it("finds links that lead nowhere, and says where to fix them", () => {
    expect(look((rows) => (rows.posts[0]!.body = "[gone](/blog/draft-post/)"))).toEqual([{ text: "It links to /blog/draft-post/, and there's nothing there.", href: `#/posts/${IDS.post}` }]);
    expect(withBody("[old](http://example.com/x)")).toEqual(["The link to example.com isn't secure. Try it with https."]);
  });

  it("knows an example from a link", () => {
    expect(withBody("`[text](/nowhere/)`\n\n```md\n[text](/nowhere/)\n```")).toEqual([]);
  });

  it("asks for words about a picture", () => {
    expect(withBody("![](/media/a.webp)")).toHaveLength(1);
    expect(withBody("![Describe the picture](/media/a.webp)")).toHaveLength(1);
    expect(withBody("![A rack with its doors off](/media/a.webp)")).toEqual([]);
  });

  it("leaves drafts and hidden entries alone", () => {
    expect(look((rows) => (rows.posts[2]!.body = "[gone](/nowhere/)"))).toEqual([]);
  });

  it("warns before a certificate runs out, and not after", () => {
    const expiring = (day: string) => look((rows) => (rows.certifications[0]!.expires_on = day)).length;
    expect([expiring("2026-08-01"), expiring("2027-08-01"), expiring("2026-01-01")]).toEqual([1, 0, 0]);
  });

  it("notices a drill nobody can finish", () => {
    expect(look((rows) => ((rows.drills[0]!.script as { solution: string[] }).solution = ["look"]))).toHaveLength(1);
  });
});

describe("a drill's script", () => {
  const script = () => fixture().drills[0]!.script;

  it("passes when it can be solved", () => {
    expect(problemsIn(script())).toEqual([]);
  });

  it("says what's in the way when it can't", () => {
    const broken = (change: (s: ReturnType<typeof script>) => void) => {
      const s = script();
      change(s);
      return problemsIn(s).join(" ");
    };
    expect(broken((s) => (s.solution = []))).toContain("Write down the commands");
    expect(broken((s) => (s.solution = ["look"]))).toContain("still broken after the last step");
    expect(broken((s) => (s.solution = ["look", "nonsense"]))).toContain("Step 2 of the solution, “nonsense”");
    expect(broken((s) => (s.commands[1]!.sets = []))).toContain("Nothing ends the drill");
    expect(broken((s) => (s.commands[1]!.when = ["typo"]))).toContain("waits for “typo”");
    expect(broken((s) => delete s.commands[0]!.label)).toContain("no button to start with");
  });
});

describe("a computer left alone", () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (name: string) => kept.get(name) ?? null,
      setItem: (name: string, value: string) => kept.set(name, value),
      removeItem: (name: string) => kept.delete(name),
    });
  });
  afterEach(() => vi.unstubAllGlobals());
  const later = (hours: number) => Date.now() + hours * 60 * 60_000;

  it("is signed out after two hours", () => {
    expect(isIdle(later(9))).toBe(false); // nobody has signed in yet
    setKeep(false);
    expect(isIdle(later(1.9))).toBe(false);
    expect(isIdle(later(2.1))).toBe(true);
  });

  it("stays signed in when its owner asked for that", () => {
    setKeep(true);
    expect(isIdle(later(500))).toBe(false);
  });
});
