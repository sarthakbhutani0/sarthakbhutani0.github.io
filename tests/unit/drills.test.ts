import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { comparison, find, FIXED, normalise, play, solvable, suggestions } from "../../src/labs/on-call/engine.ts";
import { backupSchema, type DrillScript } from "../../src/lib/content/schema.ts";

const { drills } = backupSchema.parse(JSON.parse(readFileSync(path.resolve(import.meta.dirname, "../../content/seed.json"), "utf8")));
const none = new Set<string>();

const script: DrillScript = {
  prompt: "$", metric: "Errors", hints: ["Look"], solution: ["look", "fix it"],
  commands: [
    { match: ["ps aux"], output: "USER COMMAND\nroot init\napp orders\napp orders-worker", label: "List programs" },
    { match: ["look"], output: "It is off.", sets: ["looked"], label: "Look" },
    { match: ["fix *"], when: ["looked"], output: "Done.", sets: [FIXED], label: "Fix it", offer_when: ["looked"] },
    { match: ["fix *"], output: "Fix what?" },
    { match: ["kubectl get pods"], output: "one\ntwo" },
    { match: ["kubectl rollout undo deployments web"], output: "undone" },
  ],
};
const say = (input: string, flags: ReadonlySet<string> = none) => play(script, flags, input);

describe("the pretend machine", () => {
  it("answers by what has happened so far", () => {
    expect(say("fix it").reply.output).toBe("Fix what?");
    const { flags } = say("look");
    expect(say("fix it", flags)).toMatchObject({ reply: { output: "Done.", counts: true } });
    expect(say("fix it", flags).flags.has(FIXED)).toBe(true);
  });

  it("understands the many ways people write the same command", () => {
    for (const typed of ["kubectl get pods", "k get po", "sudo kubectl get pod -n shop", "kubectl  get pods --namespace=shop ;", "kubectl get pods -A"]) {
      expect(say(typed).reply.output, typed).toBe("one\ntwo");
    }
    for (const typed of ["kubectl rollout undo deployment/web", "k rollout undo deploy web", "kubectl -n shop rollout undo deployments/web"]) {
      expect(normalise(typed), typed).toBe("kubectl rollout undo deployments web");
    }
    // Not a kind of thing Kubernetes has, though JavaScript does.
    expect(normalise("k get constructor")).toBe("kubectl get constructor");
  });

  it("does simple pipes", () => {
    expect(say("ps aux | grep orders").reply.output).toBe("app orders\napp orders-worker");
    expect(say("ps aux | grep -i ORDERS | wc -l").reply.output).toBe("2");
    expect(say("ps aux | grep -v root | head -n 1").reply.output).toBe("USER COMMAND");
    expect(say("ps aux | awk '{print $1}'").reply.aside).toMatch(/only pretending/);
  });

  it("stays in character for everything else", () => {
    expect(say("frobnicate --now").reply.output).toBe("bash: frobnicate: command not found");
    expect(say("ps -T").reply.aside).toMatch(/Right tool/);
    expect(say("rm -rf /").reply.aside).toMatch(/^That would/);
    expect(say("help").reply).toMatchObject({ counts: false });
    expect(say("clear").reply.clear).toBe(true);
    expect(say("   ").reply.counts).toBe(false);
  });

  it("only offers buttons that would do something now", () => {
    expect(suggestions(script, none).map((s) => s.label)).toEqual(["List programs", "Look"]);
    expect(suggestions(script, new Set(["looked"])).map((s) => s.label)).toEqual(["List programs", "Look", "Fix it"]);
  });

  it("treats what people type as text, not as a pattern", () => {
    expect(say(".*").reply.output).toContain("command not found");
    expect(find({ ...script, commands: [{ match: ["a.c (x)"], output: "" }] }, none, "abc (x)")).toBeUndefined();
  });
});

describe.each(drills.map((drill) => [drill.slug, drill] as const))("the drill %s", (_, { script: drill, lesson }) => {
  it("can be solved, and also by pressing buttons alone", () => {
    expect(solvable(drill)).toBe(true);
    // Every step has to teach the machine something, or a more general answer is hiding it.
    let known: ReadonlySet<string> = none;
    for (const step of drill.solution) {
      const next = play(drill, known, step).flags;
      expect([...next].join(), step).not.toBe([...known].join());
      known = next;
    }
    let flags: ReadonlySet<string> = none;
    const pressed = new Set<string>();
    for (let i = 0; i < 40 && !flags.has(FIXED); i++) {
      const next = suggestions(drill, flags).find((s) => !pressed.has(s.label + [...flags].join()));
      if (!next) break;
      pressed.add(next.label + [...flags].join());
      flags = play(drill, flags, next.command).flags;
    }
    expect(flags.has(FIXED)).toBe(true);
  });

  it("has no dead ends in its script", () => {
    const set = new Set(drill.commands.flatMap((c) => c.sets ?? []));
    const used = drill.commands.flatMap((c) => [...(c.when ?? []), ...(c.offer_when ?? [])]).map((flag) => flag.replace("!", ""));
    expect(used.filter((flag) => !set.has(flag))).toEqual([]);
    expect(lesson.length).toBeGreaterThan(400);
    // Four suggestions at a time fit on a phone, so the first screen must not offer more.
    expect(suggestions(drill, none).length).toBeGreaterThan(0);
    expect(suggestions(drill, none).length).toBeLessThanOrEqual(4);
  });
});

it("somebody who solved a drill hears how they did, in proper English", () => {
  expect(comparison(0, 0)).toBe("You're the first one here to do it.");
  expect(comparison(1, 0)).toBe("One person did it before you.");
  expect(comparison(1, 1)).toBe("Faster than the one person before you.");
  expect(comparison(3, 0)).toBe("3 people did it before you.");
  expect(comparison(3, 2)).toBe("Faster than 2 of the 3 people before you.");
  expect(comparison(3, 3)).toBe("Faster than everybody before you.");
});
