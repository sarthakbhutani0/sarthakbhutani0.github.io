"use client";

import { useSyncExternalStore } from "react";

const KEY = "theme";
const DARK = "(prefers-color-scheme: dark)";

/** Runs in <head> before the first paint, so a saved choice never flashes the other theme. */
export const themeScript = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

const isDark = () => (document.documentElement.dataset.theme ?? (matchMedia(DARK).matches ? "dark" : "light")) === "dark";

function subscribe(onChange: () => void) {
  const query = matchMedia(DARK);
  query.addEventListener("change", onChange);
  window.addEventListener("themechange", onChange);
  return () => {
    query.removeEventListener("change", onChange);
    window.removeEventListener("themechange", onChange);
  };
}

/** True at night, false by day, null before the browser has said. */
export const useNight = () => useSyncExternalStore(subscribe, isDark, () => null);

export function switchTheme() {
  const next = isDark() ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Private windows can refuse storage. The choice then lasts for this page.
  }
  window.dispatchEvent(new Event("themechange"));
}
