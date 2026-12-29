/** What changed between two versions of something, line by line, for the history. */
import { AREAS } from "@/lib/areas";

export interface DiffLine {
  kind: "same" | "gone" | "new";
  text: string;
}

/** Too long to compare line by line without making the browser wait. */
const MOST = 1500;

/** Finds the longest run of lines two texts share, and marks the rest as gone or new. */
export function diffLines(before: string[], after: string[]): DiffLine[] {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let end = 0;
  while (end < before.length - start && end < after.length - start && before.at(-1 - end) === after.at(-1 - end)) end++;

  const a = before.slice(start, before.length - end);
  const b = after.slice(start, after.length - end);
  const middle: DiffLine[] = [];
  if (a.length > MOST || b.length > MOST) {
    middle.push(...a.map((text) => ({ kind: "gone", text }) as const), ...b.map((text) => ({ kind: "new", text }) as const));
  } else {
    // longest[i][j] is how many lines a[i..] and b[j..] have in common, in order.
    const longest = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
    for (let i = a.length - 1; i >= 0; i--) {
      for (let j = b.length - 1; j >= 0; j--) longest[i]![j] = a[i] === b[j] ? longest[i + 1]![j + 1]! + 1 : Math.max(longest[i + 1]![j]!, longest[i]![j + 1]!);
    }
    let i = 0;
    let j = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) {
        middle.push({ kind: "same", text: a[i++]! });
        j++;
      } else if (j >= b.length || (i < a.length && longest[i + 1]![j]! >= longest[i]![j + 1]!)) {
        middle.push({ kind: "gone", text: a[i++]! });
      } else {
        middle.push({ kind: "new", text: b[j++]! });
      }
    }
  }
  const same = (text: string) => ({ kind: "same", text }) as const;
  return [...before.slice(0, start).map(same), ...middle, ...before.slice(before.length - end).map(same)];
}

/** Keeps the changes and a line around each. A gap says how much was left out. */
export function onlyChanges(lines: DiffLine[]): (DiffLine | { kind: "gap"; lines: number })[] {
  const near = lines.map((_, i) => [i - 1, i, i + 1].some((n) => lines[n] && lines[n].kind !== "same"));
  const shown: (DiffLine | { kind: "gap"; lines: number })[] = [];
  let skipped = 0;
  const gap = () => {
    if (skipped > 0) shown.push({ kind: "gap", lines: skipped });
    skipped = 0;
  };
  lines.forEach((line, i) => {
    if (!near[i]) return void skipped++;
    gap();
    shown.push(line);
  });
  gap();
  return shown;
}

/** Any value as lines a person can compare: a text by its own lines, a list by its items. */
export function linesOf(value: unknown): string[] {
  if (value === null || value === undefined || value === "") return [];
  if (typeof value === "string") return value.split("\n");
  if (typeof value === "boolean") return [value ? "On" : "Off"];
  if (Array.isArray(value)) return value.flatMap((item) => (typeof item === "object" ? [summary(item as object)] : [String(item)]));
  if (typeof value === "object") return JSON.stringify(value, null, 2).split("\n");
  return [String(value)];
}

const ID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/;
/** One line for one item of a list: its words, without the ids only the database cares about. */
const summary = (item: object) =>
  Object.values(item)
    .filter((part) => (typeof part === "string" && part !== "" && !ID.test(part) && !(AREAS as readonly string[]).includes(part)) || part === false)
    .map((part) => (part === false ? "hidden" : String(part)))
    .join(", ");
