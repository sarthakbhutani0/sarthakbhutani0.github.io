"use client";

import { useCluster } from "./provider";
import styles from "./cluster.module.css";

/** A real switch for one server, so nobody needs a mouse, or 3D, to unplug something. */
export function BoxSwitch({ box, children }: { box: string; children: React.ReactNode }) {
  const { unplugged, toggle } = useCluster();
  return (
    <button type="button" role="switch" aria-checked={!unplugged.has(box)} className={styles.switch} onClick={() => toggle(box)}>
      <i aria-hidden="true" />
      {children}
    </button>
  );
}
