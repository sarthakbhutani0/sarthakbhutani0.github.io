"use client";

import type { ReactNode } from "react";
import { ArrowUpRight } from "@/components/icons";
import { Pattern } from "@/components/pattern/pattern";
import type { Area } from "@/lib/areas";
import { local } from "@/lib/site";
import styles from "./admin.module.css";

interface Props {
  title: ReactNode;
  /** A line over the title, such as the way back to the list. */
  above?: ReactNode;
  intro?: ReactNode;
  /** Buttons that belong to the whole screen. */
  actions?: ReactNode;
  /** A picture at the side: the same one the page has on the site, or one for the screen itself. */
  art?: { name: string; area: Area };
  /** Something that belongs under the title, across the whole width. */
  below?: ReactNode;
  /** Leaves more room for the work itself. */
  compact?: boolean;
  children: ReactNode;
}

/** Every screen is laid out like a page of the site: what it is, a line, and then the work. */
export function Screen({ title, above, intro, actions, art, below, compact, children }: Props) {
  return (
    <div className={styles.screen}>
      <header className={styles.opening} data-compact={compact || undefined}>
        <div>
          {above && <div className={styles.above}>{above}</div>}
          <h1 tabIndex={-1}>{title}</h1>
          {intro && <p className={styles.intro}>{intro}</p>}
          {actions && <div className={styles.actions}>{actions}</div>}
        </div>
        {art && <Pattern {...art} rows={compact ? 7 : 4} columns={compact ? 10 : 7} className={styles.art} />}
        {below}
      </header>
      <div className={styles.sheet}>{children}</div>
    </div>
  );
}

/** A small lamp. Decoration, because the words next to it say the same. */
export const Light = ({ busy, off, blink }: { busy?: boolean; off?: boolean; blink?: boolean }) => (
  <i className={styles.light} data-light={off ? "off" : busy ? "busy" : undefined} data-blink={blink || undefined} aria-hidden="true" />
);

export const ViewLink = ({ path, children = "See it on the site" }: { path: string; children?: ReactNode }) => (
  <a href={local(path)} target="_blank" rel="noopener" className="button small quiet">
    {children}
    <ArrowUpRight size={18} aria-hidden="true" />
  </a>
);

export interface Note {
  text: string;
  bad?: boolean;
}

/** How something went. Screen readers hear about problems at once, and about successes when they're ready. */
export const Said = ({ note, className }: { note: Note; className?: string }) => (
  <p role={note.bad ? "alert" : "status"} className={`${note.bad ? styles.bad : styles.help} ${className ?? ""}`}>
    {note.text}
  </p>
);
