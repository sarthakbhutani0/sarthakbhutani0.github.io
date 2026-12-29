"use client";

import Link from "next/link";
import { useContent } from "@/components/content-provider";
import { Check } from "@/components/icons";
import type { Drill } from "@/lib/content/schema";
import { clock } from "@/lib/dates";
import { useDone } from "./done";
import { DIFFICULTY } from "./drill";
import { readPager } from "./pager";
import styles from "./shelf.module.css";

/** Drills as pagers on a shelf. The ones you've fixed stop ringing. */
export function Shelf({ only, level: Heading = "h2" }: { only?: Drill[]; level?: "h2" | "h3" }) {
  const all = useContent().drills;
  const drills = only ?? all;
  const done = useDone();
  return (
    <ul className={styles.shelf}>
      {drills.map((drill) => {
        const { time, text } = readPager(drill.pager);
        const best = done[drill.slug];
        return (
          <li key={drill.id}>
            <Link href={`/labs/on-call/${drill.slug}/`} data-fixed={best !== undefined || undefined}>
              <i aria-hidden="true" />
              <span className={styles.screen} aria-hidden="true">
                {best === undefined ? (
                  <>
                    <b>{time}</b>
                    {text}
                  </>
                ) : (
                  <>
                    <b>{clock(best)}</b>
                    Fixed. Go back to sleep.
                  </>
                )}
              </span>
              <Heading>{drill.title}</Heading>
              <span className={styles.level}>
                {best === undefined ? (
                  DIFFICULTY[drill.difficulty]
                ) : (
                  <>
                    <Check size={17} aria-hidden="true" /> Your best is {clock(best)}
                  </>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
