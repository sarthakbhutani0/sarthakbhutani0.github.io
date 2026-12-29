import type { CSSProperties } from "react";
import { AREA_COLOURS, type Area } from "@/lib/areas";
import styles from "./pattern.module.css";

/** Repeatable randomness that is different for every name. */
function dice(name: string) {
  let seed = [...name].reduce((sum, letter) => (Math.imul(sum, 31) + letter.charCodeAt(0)) >>> 0, 17) || 1;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** Every pattern is made this wide, and shows as much of it as there's room for. So it's the same one in every size. */
const FULL = 12;

/**
 * The front of a server that exists only once: every name gets its own arrangement of modules, in
 * the colour of its area. Posts and projects have this where others have a stock photo.
 */
export function Pattern({ name, area, rows = 5, columns = 8, className }: { name: string; area: Area; rows?: number; columns?: number; className?: string }) {
  const random = dice(name);
  const [cell, high, gap] = [20, 14, 3];
  const blocks: { x: number; y: number; wide: number; tone: "full" | "half" | "soft" | "free" }[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < FULL; ) {
      const wide = 1 + Math.floor(random() * 3);
      const luck = random();
      const seen = Math.min(wide, columns - column);
      if (seen > 0) blocks.push({ x: column, y: row, wide: seen, tone: luck < 0.2 ? "full" : luck < 0.42 ? "half" : luck < 0.76 ? "soft" : "free" });
      column += wide;
    }
  }
  return (
    <svg
      viewBox={`0 0 ${columns * cell - gap} ${rows * (high + gap) - gap}`}
      className={`${styles.pattern} ${className ?? ""}`}
      style={{ "--tint": AREA_COLOURS[area] } as CSSProperties}
      aria-hidden="true"
    >
      {blocks.map(({ x, y, wide, tone }) => (
        <g key={`${x} ${y}`} className={styles[tone]} transform={`translate(${x * cell} ${y * (high + gap)})`}>
          <rect width={wide * cell - gap} height={high} rx="2.4" />
          {tone !== "free" && <circle cx={wide * cell - gap - 4.4} cy={high / 2} r="1.5" />}
        </g>
      ))}
    </svg>
  );
}
