import type { CSSProperties, ReactNode } from "react";
import { Pattern } from "@/components/pattern/pattern";
import { AREA_COLOURS, type Area } from "@/lib/areas";
import styles from "./entries.module.css";

/** The top of a page: what it's called and what it's about. With `art` it also gets a pattern of its own. */
export function Opening({ title, summary, above, art, children }: { title: string; summary?: string; above?: ReactNode; art?: { name: string; area: Area }; children?: ReactNode }) {
  return (
    <header className={styles.opening} data-art={art ? "" : undefined} style={art && ({ "--tint": AREA_COLOURS[art.area] } as CSSProperties)}>
      <div className="wrap">
        <div className={styles.words}>
          {above}
          <h1 className="title">{title}</h1>
          {summary && <p className="lead">{summary}</p>}
          {children}
        </div>
      </div>
      {art && (
        <div className={styles.art}>
          <Pattern name={art.name} area={art.area} rows={10} columns={10} />
        </div>
      )}
    </header>
  );
}
