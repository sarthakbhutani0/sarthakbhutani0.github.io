"use client";

import { createContext, startTransition, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { fetchContent, fetchVersion, hasDatabase } from "@/lib/api";
import type { SiteContent } from "@/lib/content/schema";

interface State {
  content: SiteContent;
  /** True once we know whether there is anything newer than this build. */
  settled: boolean;
}

const Content = createContext<State | null>(null);

/**
 * Pages arrive as finished HTML. Once one is open, this asks the database for its version
 * and swaps in newer content, so an edit shows up before the site has been rebuilt. If the
 * database can't be reached, the page simply stays as it was built.
 */
export function ContentProvider({ initial, children }: { initial: SiteContent; children: ReactNode }) {
  const [content, setContent] = useState(initial);
  const [settled, setSettled] = useState(!hasDatabase);

  // "Today" on the certifications chart is today, not the day of the build.
  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    startTransition(() => setContent((now) => (now.as_of < today ? { ...now, as_of: today } : now)));
  }, []);

  useEffect(() => {
    if (!hasDatabase) return;
    const abort = new AbortController();
    const refresh = async () => {
      if ((await fetchVersion(abort.signal)) === initial.version) return;
      const fresh = await fetchContent({ signal: abort.signal });
      startTransition(() => setContent(fresh));
    };
    refresh()
      .catch(() => {})
      .finally(() => !abort.signal.aborted && startTransition(() => setSettled(true)));
    return () => abort.abort();
  }, [initial.version]);

  const state = useMemo(() => ({ content, settled }), [content, settled]);
  return <Content value={state}>{children}</Content>;
}

export function useContentState(): State {
  const state = useContext(Content);
  if (!state) throw new Error("useContent needs a ContentProvider above it");
  return state;
}

export const useContent = () => useContentState().content;
