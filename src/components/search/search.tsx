"use client";

import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { Search } from "@/components/icons";
import styles from "./search.module.css";

const Context = createContext<() => void>(() => {});
/** Opens the search from anywhere on the site. */
export const useSearch = () => useContext(Context);

const load = () => import("./palette");
const Palette = lazy(load);

const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** Ctrl K or / opens a search, and Ctrl K closes it again. */
export function useSearchKeys(setOpen: Dispatch<SetStateAction<boolean>>) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const command = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey;
      const slash = event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey && !typing(event.target);
      if (!command && !slash) return;
      event.preventDefault();
      setOpen((now) => (command ? !now : true));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [setOpen]);
}

/** The search's code is only fetched by people who use it. */
export function SearchProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const show = useCallback(() => setOpen(true), []);
  useSearchKeys(setOpen);

  return (
    <Context value={show}>
      {children}
      {open && (
        <Suspense>
          <Palette close={() => setOpen(false)} />
        </Suspense>
      )}
    </Context>
  );
}

export function SearchButton() {
  const show = useSearch();
  return (
    <button type="button" className={styles.open} onClick={show} onPointerEnter={load} onFocus={load} aria-label="Search" title="Search (Ctrl K)">
      <Search size={20} aria-hidden="true" />
    </button>
  );
}
