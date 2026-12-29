/**
 * Signs the owner out after two quiet hours, in case the laptop was left open. "Keep me signed
 * in" at the door switches this off for one browser.
 */
import { useEffect } from "react";

const LONGEST = 2 * 60 * 60_000;
const SEEN = "admin seen";
const KEEP = "admin keep";

const read = (name: string) => {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
};
const write = (name: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(name);
    else localStorage.setItem(name, value);
  } catch {
    // Without storage the sign-in doesn't outlive the page either.
  }
};

export function setKeep(keep: boolean) {
  write(KEEP, keep ? "yes" : null);
  write(SEEN, String(Date.now()));
}

export const keeps = () => read(KEEP) === "yes";

/** Every open tab writes to the same place, so working in one keeps the others signed in. */
export const isIdle = (now = Date.now()) => !keeps() && now - Number(read(SEEN) ?? now) > LONGEST;

export function useIdle(onIdle: () => void) {
  useEffect(() => {
    let written = 0;
    const touch = () => {
      const now = Date.now();
      // Coming back to a page that has been idle for too long doesn't make it fresh again.
      if (now - written < 30_000 || isIdle(now)) return;
      written = now;
      write(SEEN, String(now));
    };
    const look = () => {
      if (isIdle()) onIdle();
    };
    touch();
    const timer = setInterval(look, 30_000);
    document.addEventListener("visibilitychange", look);
    for (const event of ["pointerdown", "keydown", "scroll"]) document.addEventListener(event, touch, { passive: true, capture: true });
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
      for (const event of ["pointerdown", "keydown", "scroll"]) document.removeEventListener(event, touch, { capture: true });
    };
  }, [onIdle]);
}
