/**
 * Plays a drill. The script (content, written in the admin) lists what the pretend machine
 * understands; this decides which line of it answers what someone typed.
 */
import type { DrillCommand, DrillScript } from "../../lib/content/schema.ts";

export const FIXED = "fixed";

export interface Reply {
  output: string;
  /** Said by the site rather than the machine. */
  aside?: string;
  /** Counts towards the score. Asking for help and clearing the screen don't. */
  counts: boolean;
  clear?: boolean;
}

export interface Turn {
  reply: Reply;
  flags: ReadonlySet<string>;
}

/** People write kubectl in many ways. They all mean the same thing, so they become one. */
const KINDS: Record<string, string> = {
  po: "pods", pod: "pods", pods: "pods", no: "nodes", node: "nodes", nodes: "nodes", deploy: "deployments", deployment: "deployments", deployments: "deployments",
  svc: "services", service: "services", services: "services", cm: "configmaps", configmap: "configmaps", configmaps: "configmaps", ev: "events", event: "events", events: "events",
  ing: "ingress", ingress: "ingress", cert: "certificates", certificate: "certificates", certificates: "certificates", challenge: "challenges", challenges: "challenges",
};

export function normalise(input: string): string {
  let words = input.trim().replace(/;+$/, "").split(/\s+/).filter(Boolean);
  if (words[0] === "sudo") words = words.slice(1);
  if (words[0] === "k") words[0] = "kubectl";
  if (words[0] !== "kubectl") return words.join(" ");

  const kept: string[] = [];
  let named = false;
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    // There is one namespace in a drill, so naming it changes nothing.
    if (word === "-n" || word === "--namespace") {
      i++;
      continue;
    }
    if (/^(--namespace=|-n=|-A$|--all-namespaces$)/.test(word)) continue;
    // "deploy/checkout" and "deployment checkout" are the same thing.
    const [kind, name] = word.split("/");
    if (!named && i > 1 && Object.hasOwn(KINDS, kind!)) {
      named = true;
      kept.push(KINDS[kind!]!, ...(name ? [name] : []));
    } else {
      kept.push(word);
    }
  }
  return kept.join(" ");
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const matches = (pattern: string, typed: string) =>
  new RegExp(`^${normalise(pattern).split("*").map(escaped).join(".+")}$`).test(typed);

const holds = (conditions: string[] | undefined, flags: ReadonlySet<string>) =>
  (conditions ?? []).every((condition) => (condition.startsWith("!") ? !flags.has(condition.slice(1)) : flags.has(condition)));

export function find(script: DrillScript, flags: ReadonlySet<string>, typed: string): DrillCommand | undefined {
  return script.commands.find((command) => holds(command.when, flags) && command.match.some((pattern) => matches(pattern, typed)));
}

export function play(script: DrillScript, flags: ReadonlySet<string>, input: string): Turn {
  const typed = normalise(input);
  const same = (reply: Omit<Reply, "counts">, counts = true): Turn => ({ reply: { counts, ...reply }, flags });
  if (!typed) return same({ output: "" }, false);

  const command = find(script, flags, typed);
  if (command) {
    const next = new Set(flags);
    for (const flag of command.clears ?? []) next.delete(flag);
    for (const flag of command.sets ?? []) next.add(flag);
    return { reply: { output: command.output, aside: command.aside, counts: true }, flags: next };
  }

  // "ps aux | grep java" works even if the script only knows "ps aux".
  const [first, ...filters] = input.split("|");
  if (filters.length) {
    const start = play(script, flags, first!);
    if (find(script, flags, normalise(first!))) {
      const output = filters.reduce<string | null>((text, filter) => (text === null ? null : through(text, filter)), start.reply.output);
      if (output !== null) return { reply: { ...start.reply, output }, flags: start.flags };
      return same({ output: "", aside: "This machine is only pretending. Its pipes can do grep, head, tail, sort, uniq and wc." });
    }
  }

  const usual = builtIn(typed, script, flags);
  if (usual) return same(usual, false);

  const [name] = typed.split(" ");
  const known = script.commands.some((c) => c.match.some((pattern) => normalise(pattern).split(" ")[0] === name));
  return known
    ? same({ output: "", aside: `Right tool, but this machine doesn't know that way of using ${name}. Type help to see what it knows.` })
    : same({ output: `bash: ${name}: command not found` });
}

/** The parts of grep, head, tail, sort, uniq and wc that people reach for under pressure. */
function through(text: string, filter: string): string | null {
  const [tool, ...rest] = filter.trim().split(/\s+/);
  const lines = text.split("\n");
  const words = rest.filter((word) => !word.startsWith("-")).map((word) => word.replace(/^["']|["']$/g, ""));
  const options = rest.filter((word) => word.startsWith("-")).join("");
  if (tool === "grep" || tool === "egrep") {
    const wanted = words.join(" ").split(/\\?\|/);
    const fold = (line: string) => (options.includes("i") ? line.toLowerCase() : line);
    return lines.filter((line) => wanted.some((word) => fold(line).includes(fold(word))) !== options.includes("v")).join("\n");
  }
  if (tool === "head" || tool === "tail") {
    const count = Number((options + words.join("")).match(/\d+/)?.[0] ?? 10);
    return (tool === "head" ? lines.slice(0, count) : lines.slice(-count)).join("\n");
  }
  if (tool === "sort") return [...lines].sort().join("\n");
  if (tool === "uniq") return lines.filter((line, i) => line !== lines[i - 1]).join("\n");
  if (tool === "wc") return String(lines.filter(Boolean).length);
  return null;
}

function builtIn(typed: string, script: DrillScript, flags: ReadonlySet<string>): Omit<Reply, "counts"> | null {
  const [name] = typed.split(" ");
  if (typed === "help") {
    const list = suggestions(script, flags).map(({ command, label }) => `${command.padEnd(44)} ${label}`);
    return { output: [...list, `${"clear".padEnd(44)} Wipe the screen`].join("\n") };
  }
  if (typed === "clear") return { output: "", clear: true };
  if (/^rm (-rf?|-fr) \/( |$|\*)/.test(typed)) return { output: "", aside: "That would certainly stop the alerts. No." };
  if (["reboot", "shutdown", "poweroff", "halt"].includes(name!)) return { output: "", aside: "Turning it off and on again might even work, and then nobody would know why. Try to find the cause." };
  if (["vi", "vim", "nano", "emacs"].includes(name!)) return { output: "", aside: "You don't have time to learn how to quit. Fix it from the command line." };
  if (["exit", "logout"].includes(name!)) return { output: "", aside: "You're on call. There is no exit." };
  if (name === "whoami") return { output: "root" };
  if (name === "man") return { output: "", aside: "Reading the manual at 3 am. Respect. Try help, it's shorter here." };
  return null;
}

export interface Suggestion {
  command: string;
  label: string;
}

/** Labelled commands that would do something now, for people who'd rather press a button. */
export function suggestions(script: DrillScript, flags: ReadonlySet<string>): Suggestion[] {
  return script.commands
    .filter((command) => command.label && holds(command.offer_when, flags) && find(script, flags, normalise(command.match[0]!)) === command)
    .map((command) => ({ command: command.match[0]!, label: command.label! }));
}

/** Plays the script's own solution. A drill that fails this can't be finished by anyone. */
export function solvable(script: DrillScript): boolean {
  let flags: ReadonlySet<string> = new Set();
  for (const command of script.solution) {
    if (!find(script, flags, normalise(command))) return false;
    flags = play(script, flags, command).flags;
  }
  return flags.has(FIXED);
}

/** How somebody did next to the people who solved it before them. Nobody is told that they were slow. */
export function comparison(others: number, slower: number): string {
  if (others === 0) return "You're the first one here to do it.";
  if (slower === 0) return others === 1 ? "One person did it before you." : `${others} people did it before you.`;
  if (slower < others) return `Faster than ${slower} of the ${others} people before you.`;
  return others === 1 ? "Faster than the one person before you." : "Faster than everybody before you.";
}
