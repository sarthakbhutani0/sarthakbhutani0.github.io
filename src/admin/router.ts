/** Screens live after the # in the address, because the host only serves files. */
import { useSyncExternalStore } from "react";

type Leave = (goOn: () => void) => void;

const listeners = new Set<() => void>();
let shown = "";
/** Goes up each time the owner goes somewhere, so the screen starts afresh. */
let visit = 0;
let unsaved = false;
let confirmLeaving: Leave = (goOn) => goOn();

const notify = () => listeners.forEach((listener) => listener());

function onHashChange() {
  const wanted = location.hash;
  if (wanted === shown) return;
  if (unsaved) history.replaceState(null, "", shown || "#/");
  leave(() => go(wanted));
}

const onBeforeUnload = (event: BeforeUnloadEvent) => {
  if (unsaved) event.preventDefault();
};

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    shown = location.hash;
    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("beforeunload", onBeforeUnload);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    window.removeEventListener("hashchange", onHashChange);
    window.removeEventListener("beforeunload", onBeforeUnload);
  };
}

/** "#/posts/new" becomes ["posts", "new"]. */
export function useRoute(): { path: string[]; visit: number } {
  const now = useSyncExternalStore(subscribe, () => `${visit} ${shown || location.hash}`, () => "0 ");
  const [number, hash] = now.split(" ");
  return { path: hash!.replace(/^#\/?/, "").split("/").filter(Boolean), visit: Number(number) };
}

/** Shows a screen straight away. Links do the same through their address. */
export const go = (hash: string) => {
  if (location.hash !== hash) history.pushState(null, "", hash);
  shown = hash;
  visit++;
  notify();
};

/** Runs something that would lose unsaved work, once the owner has agreed to that. */
export const leave = (goOn: () => void) => {
  if (!unsaved) return goOn();
  confirmLeaving(() => {
    unsaved = false;
    goOn();
  });
};

/** Points the address at an entry that has just got its own, without starting the screen afresh. */
export const settle = (path: string) => {
  shown = `#/${path}`;
  history.replaceState(null, "", shown);
  notify();
};

export const setUnsaved = (value: boolean) => {
  unsaved = value;
};

export const onLeaving = (handler: Leave) => {
  confirmLeaving = handler;
};
