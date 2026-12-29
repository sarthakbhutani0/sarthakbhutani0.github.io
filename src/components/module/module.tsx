import type { CSSProperties, ReactNode } from "react";
import styles from "./module.module.css";

/** The flat cousin of the modules in the rack: a latch in the colour of its area, a name and a light. */
export function Module({ color, children, light = "on", learning, size = "small", className }: {
  color: string;
  children: ReactNode;
  light?: "on" | "waiting" | "off" | null;
  learning?: boolean;
  size?: "small" | "large";
  className?: string;
}) {
  return (
    <span className={`${styles.module} ${className ?? ""}`} data-size={size} style={{ "--tint": color } as CSSProperties}>
      <span className={styles.name}>{children}</span>
      {learning ? <Plate /> : light && <i className={styles.light} data-light={light} aria-hidden="true" />}
    </span>
  );
}

/** What a learner driver has on the car. Its meaning is always written next to it. */
export const Plate = () => <i className={styles.plate} aria-hidden="true">L</i>;

/** Only the colour of an area, for lists that say its name anyway. */
export const Tint = ({ color, className }: { color: string; className?: string }) => (
  <i className={`${styles.tint} ${className ?? ""}`} style={{ "--tint": color } as CSSProperties} aria-hidden="true" />
);
