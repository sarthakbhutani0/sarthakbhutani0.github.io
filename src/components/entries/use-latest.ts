"use client";

import { useEffect, useState } from "react";
import { fetchBody, hasDatabase, type BodyKind } from "@/lib/api";

/** Something long that belongs to an entry, and which edit of the entry it goes with. */
export type Dated<T> = T & { updatedAt: string };

/**
 * The long part of an entry. The build passes in a finished one; if the entry has been edited
 * since, the newer one is fetched. `read` turns the stored text into what the page shows, and
 * has to be the same function every time.
 */
export function useLatest<T extends object>(kind: BodyKind, slug: string, updatedAt: string | undefined, built: Dated<T> | null, read: (source: string) => Promise<T>): Dated<T> | null {
  const [fetched, setFetched] = useState<Dated<T> | null>(null);

  useEffect(() => {
    if (!hasDatabase || !updatedAt || built?.updatedAt === updatedAt) return;
    const abort = new AbortController();
    fetchBody(kind, slug, abort.signal)
      .then((source) => (source === null ? null : read(source)))
      .then((result) => result && !abort.signal.aborted && setFetched({ ...result, updatedAt }))
      .catch(() => {});
    return () => abort.abort();
  }, [kind, slug, updatedAt, built?.updatedAt, read]);

  return fetched?.updatedAt === updatedAt ? fetched : built;
}
