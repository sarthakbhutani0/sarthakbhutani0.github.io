"use client";

import { useSyncExternalStore } from "react";

/** Which drills this visitor has finished, and how fast. Kept in their own browser only. */
export type Done = Readonly<Record<string, number>>;

const KEY = "drills-done";
const NONE: Done = {};
let kept: { raw: string | null; done: Done } = { raw: null, done: NONE };

function read(): Done {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw !== kept.raw) kept = { raw, done: (JSON.parse(raw ?? "null") as Done | null) ?? NONE };
  } catch {
    // No storage, or something else wrote there. Then nothing has been finished yet.
  }
  return kept.done;
}

const subscribe = (onChange: () => void) => {
  window.addEventListener(KEY, onChange);
  return () => window.removeEventListener(KEY, onChange);
};

export const useDone = () => useSyncExternalStore(subscribe, read, () => NONE);

export function markDone(slug: string, seconds: number) {
  const now = read();
  const done = { ...now, [slug]: Math.min(seconds, now[slug] ?? Infinity) };
  try {
    localStorage.setItem(KEY, JSON.stringify(done));
  } catch {
    kept = { ...kept, done };
  }
  window.dispatchEvent(new Event(KEY));
}
