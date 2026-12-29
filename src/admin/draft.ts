"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { z } from "zod";
import type { Values } from "./collections";
import { messageOf } from "./db";
import { setUnsaved } from "./router";
import { fieldErrors, withoutStamp } from "./text";

export interface Status {
  kind: "idle" | "saving" | "saved" | "failed";
  text: string;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What was being typed when the page closed, the battery died or the browser crashed. */
export interface Kept {
  at: string;
  values: Values;
}

const nameOf = (key: string) => `unsaved ${key}`;
function readKept(key: string): Kept | null {
  try {
    const kept = JSON.parse(localStorage.getItem(nameOf(key)) ?? "null") as Kept | null;
    return kept && typeof kept.at === "string" && typeof kept.values === "object" ? kept : null;
  } catch {
    return null;
  }
}
let closing = false;
function keep(key: string, values: Values | null) {
  if (closing) return;
  try {
    if (values) localStorage.setItem(nameOf(key), JSON.stringify({ at: new Date().toISOString(), values } satisfies Kept));
    else localStorage.removeItem(nameOf(key));
  } catch {
    // Storage can be full or switched off. Saving to the database still works.
  }
}
/** Signing out leaves nothing readable behind on a shared computer. The page is loaded again right after. */
export function forgetAllKept() {
  closing = true;
  try {
    for (const name of Object.keys(localStorage)) if (name.startsWith(nameOf(""))) localStorage.removeItem(name);
  } catch {}
}

/**
 * What is being typed, what was last saved, and the steps between them. Nothing reaches the
 * database unless it passes the same rules the build applies, so a save can't break a build.
 * A copy of unsaved work stays in this browser under `key` until it's saved or thrown away.
 */
export function useDraft<T extends Values>(key: string, initial: T, schema: z.ZodType, store: (values: T) => Promise<T>) {
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>({ kind: "idle", text: "" });
  const [found, setFound] = useState<Kept | null>(() => {
    const kept = readKept(key);
    return kept && !same(withoutStamp({ ...initial, ...kept.values }), withoutStamp(initial)) ? kept : null;
  });
  const latest = useRef(draft);
  const dirty = !same(draft, saved);

  useEffect(() => {
    latest.current = draft;
  }, [draft]);

  useEffect(() => {
    setUnsaved(dirty);
    return () => setUnsaved(false);
  }, [dirty]);

  // While an older copy is on offer, it stays where it is.
  const unwritten = useRef<Values | null>(null);
  useEffect(() => {
    if (found) return;
    unwritten.current = dirty ? withoutStamp(draft) : null;
    if (!dirty) return keep(key, null);
    const timer = setTimeout(() => {
      keep(key, unwritten.current);
      unwritten.current = null;
    }, 500);
    return () => clearTimeout(timer);
  }, [key, draft, dirty, found]);
  // A sign-in that runs out takes the whole screen away, maybe within that half second.
  useEffect(
    () => () => {
      if (unwritten.current) keep(key, unwritten.current);
    },
    [key],
  );

  const change = useCallback((changes: Partial<T>) => {
    setDraft((now) => ({ ...now, ...changes }));
    setErrors((now) => Object.fromEntries(Object.entries(now).filter(([name]) => !(name in changes))));
    setStatus((now) => (now.kind === "saving" ? now : { kind: "idle", text: "" }));
  }, []);

  const save = useCallback(
    async (changes: Partial<T> = {}, done = "Saved"): Promise<T | null> => {
      const sent = latest.current;
      const next = { ...sent, ...changes };
      const checked = schema.safeParse(next);
      if (!checked.success) {
        const problems = fieldErrors(checked.error);
        setErrors(problems);
        setStatus({ kind: "failed", text: "Not saved. Check the fields marked in red." });
        // Some fields are one box, others a group of controls with a shared label. Of all the
        // wrong ones this finds the one that comes first on the screen.
        const wrong = Object.keys(problems).map((name) => `#field-${name}, [aria-labelledby="field-${name}-label"] :is(input, button)`);
        document.querySelector<HTMLElement>(wrong.join(", "))?.focus();
        return null;
      }
      setStatus({ kind: "saving", text: "Saving" });
      try {
        // The schema trims and tidies, so what is stored is what it returned.
        const row = await store({ ...next, ...(checked.data as Values) } as T);
        // A new entry gets another key once it has been saved, so its copy has to go now.
        keep(key, null);
        setSaved(row);
        // Keep anything typed while the save was on its way.
        setDraft((now) => (now === sent ? row : { ...row, ...Object.fromEntries(Object.entries(now).filter(([name, value]) => !same(value, sent[name]))) }));
        setErrors({});
        setStatus({ kind: "saved", text: done });
        return row;
      } catch (error) {
        setStatus({ kind: "failed", text: messageOf(error) });
        return null;
      }
    },
    [key, schema, store],
  );

  /** Puts the copy from last time into the form, or throws it away. Saving is still up to the owner. */
  const answer = useCallback(
    (bringBack: boolean) => {
      if (bringBack && found) change(found.values as Partial<T>);
      else keep(key, null);
      setFound(null);
    },
    [change, found, key],
  );

  return { draft, dirty, errors, status, change, save, found, answer };
}
