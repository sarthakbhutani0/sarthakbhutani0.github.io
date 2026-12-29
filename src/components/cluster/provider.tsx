"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useContent } from "@/components/content-provider";
import type { Guest } from "@/lib/content/schema";
import { clusterOf, hostsOf, type ClusterModel } from "./model";
import { healthOf, homeless, type Health } from "./scheduler";

interface Cluster extends ClusterModel {
  unplugged: ReadonlySet<string>;
  health: Health;
  /** How many modules found no free bay. */
  waiting: number;
  toggle: (box: string) => void;
  plugIn: () => void;
  unplugAll: () => void;
  /** This visitor's own module, shown to them before anyone else has approved it. */
  own: Guest | null;
  setOwn: (guest: Guest | null) => void;
}

const Context = createContext<Cluster | null>(null);

const OWN = "own-pod";
let kept: { raw: string | null; guest: Guest | null } = { raw: null, guest: null };
const readOwn = (): Guest | null => {
  try {
    const raw = localStorage.getItem(OWN);
    if (raw !== kept.raw) kept = { raw, guest: raw ? (JSON.parse(raw) as Guest) : null };
  } catch {
    // No storage, or something else wrote there. Then there is none to show.
  }
  return kept.guest;
};
const subscribeOwn = (onChange: () => void) => {
  window.addEventListener("own-pod", onChange);
  return () => window.removeEventListener("own-pod", onChange);
};

/** Which servers are unplugged is one fact for the whole site, so it survives going from page to page. */
export function ClusterProvider({ children }: { children: ReactNode }) {
  const content = useContent();
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const own = useSyncExternalStore(subscribeOwn, readOwn, () => null);
  const { boxes, pods } = useMemo(() => clusterOf(content, own), [content, own]);
  const unplugged = useMemo(() => new Set([...off].filter((id) => boxes.some((box) => box.id === id))), [off, boxes]);
  const health = healthOf(boxes.length, unplugged.size);
  const waiting = homeless(pods.filter((pod) => pod.home).length, hostsOf(boxes), unplugged);

  // The page takes its light from the cluster: see the top of globals.css.
  useEffect(() => {
    const page = document.documentElement;
    page.dataset.health = health;
    page.style.setProperty("--dim", String(boxes.length ? unplugged.size / boxes.length : 0));
  }, [health, unplugged, boxes]);

  const toggle = useCallback((id: string) => {
    setOff((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);
  const plugIn = useCallback(() => setOff(new Set()), []);
  const unplugAll = useCallback(() => setOff(new Set(boxes.map((box) => box.id))), [boxes]);
  const setOwn = useCallback((guest: Guest | null) => {
    try {
      if (guest) localStorage.setItem(OWN, JSON.stringify(guest));
      else localStorage.removeItem(OWN);
    } catch {
      kept = { raw: null, guest };
    }
    window.dispatchEvent(new Event("own-pod"));
  }, []);

  const value = useMemo(
    () => ({ boxes, pods, unplugged, health, waiting, toggle, plugIn, unplugAll, own, setOwn }),
    [boxes, pods, unplugged, health, waiting, toggle, plugIn, unplugAll, own, setOwn],
  );
  return <Context value={value}>{children}</Context>;
}

export function useCluster(): Cluster {
  const cluster = useContext(Context);
  if (!cluster) throw new Error("useCluster needs a ClusterProvider above it");
  return cluster;
}

/** "Akamai", "Akamai and Guests", "Akamai, Cisco TAC and Guests" */
export function namesOf(boxes: ClusterModel["boxes"], ids: ReadonlySet<string>): string {
  const names = boxes.filter((box) => ids.has(box.id)).map((box) => box.label);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "");
}
