"use client";

import { useSyncExternalStore } from "react";

/** Null while the page is still the one that was built, which can't know. */
export function useMedia(query: string): boolean | null {
  return useSyncExternalStore(
    (onChange) => {
      const list = matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => matchMedia(query).matches,
    () => null,
  );
}

export const PHONE = "(max-width: 860px)";
export const LESS_MOTION = "(prefers-reduced-motion: reduce)";
