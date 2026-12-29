import type { z } from "zod";

/** An ISO moment as the value of a datetime-local input, in this computer's time zone. */
export function toLocalInput(moment: string | null): string {
  if (!moment) return "";
  const date = new Date(moment);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null);

export const localMoment = (moment: string) =>
  new Date(moment).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** "just now", "5 minutes ago", "yesterday", and the date once it's more than a week. */
export function ago(moment: string, now = Date.now()): string {
  const minutes = Math.floor((now - Date.parse(moment)) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${count(minutes, "minute")} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${count(hours, "hour")} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "yesterday";
  return days < 8 ? `${days} days ago` : localMoment(moment).replace(/,.*$/, "");
}

/** A row without its stamp, which changes with every save and says nothing about what was typed. */
export function withoutStamp<T extends Record<string, unknown>>(row: T): Omit<T, "updated_at"> {
  const rest = { ...row };
  delete rest.updated_at;
  return rest;
}

export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

export function fileSize(bytes: number): string {
  return bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** The next round number that halves cleanly, so the axis never shows "2.5 views". */
export function roundUp(n: number): number {
  if (n <= 4) return 4;
  const size = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 4, 6, 8, 10].map((m) => m * size).find((m) => m >= n)!;
}

/** What one item of each list is called when something is wrong with it. */
const PLACES: Record<string, string> = {
  links: "Link", points: "Line", sections: "Section", tags: "Item", skills: "Skill", list: "Area", commands: "Command", hints: "Hint", solution: "Step",
};

/** One finding of the schema in plain words. The schema's own messages come through as they are. */
function inWords(issue: z.core.$ZodIssue): string {
  switch (issue.code) {
    case "too_big":
      return `Keep this to ${issue.maximum} ${issue.origin === "string" ? "characters" : issue.origin === "array" ? "or fewer" : "or less"}`;
    case "too_small":
      if (issue.origin === "number" || issue.origin === "int") return `Use ${issue.minimum} or more`;
      return issue.origin === "array" ? `Add at least ${issue.minimum}` : issue.message;
    case "invalid_type":
      return issue.expected === "int" ? "Use a whole number" : "Required";
    case "invalid_format":
      return issue.format === "date" ? "Pick a date" : issue.message;
    case "invalid_union":
      return "Check this address";
    default:
      return issue.message;
  }
}

/** Turns what the schema found into one message per field. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const found: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "form");
    if (field in found) continue;
    const text = inWords(issue);
    // "Command 3: Required" says where to look in a long list.
    const at = issue.path.findIndex((part) => typeof part === "number");
    found[field] = at > 0 ? `${PLACES[String(issue.path[at - 1])] ?? "Item"} ${Number(issue.path[at]) + 1}: ${text}` : text;
  }
  return found;
}
