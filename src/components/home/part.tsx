import type { ReactNode } from "react";
import type { SectionId } from "@/lib/content/schema";
import styles from "./part.module.css";

export interface PartProps {
  title: string;
  intro: string;
}

/** One part of the home page: white, grey or black, with a heading and what goes under it. */
export function Part({ id, title, intro, tone, aside, children }: PartProps & { id: SectionId; tone: "paper" | "soft" | "night"; aside?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className={`${styles.part} ${tone === "night" ? "night" : styles[tone]}`} aria-labelledby={`${id}-title`}>
      <div className="wrap">
        <header className={`split ${styles.head}`}>
          <h2 id={`${id}-title`} className="heading">
            {title}
          </h2>
          {intro && <p className="lead">{intro}</p>}
          {aside && <div className={styles.aside}>{aside}</div>}
        </header>
        {children}
      </div>
    </section>
  );
}
