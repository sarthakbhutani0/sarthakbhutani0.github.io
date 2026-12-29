"use client";

import { useEffect, useState, type ReactNode } from "react";
import { LESS_MOTION, useMedia } from "@/components/use-media";
import { clock } from "@/lib/dates";
import styles from "./pager.module.css";

export type PagerState = "ringing" | "working" | "fixed";

/** "02:47. web-03: the disk is full" has its time on a line of its own. */
export function readPager(message: string): { time: string; text: string } {
  const match = /^(\d\d:\d\d)[.,]?\s+(.*)$/s.exec(message);
  return match ? { time: match[1]!, text: match[2]! } : { time: "", text: message };
}

const COUNT = 30;
const low = (n: number) => 5 + ((n * 37) % 7);
const high = (n: number) => 72 + ((n * 53) % 27);
const START = Array.from({ length: COUNT }, (_, i) => (i < COUNT - 9 ? low(i) : high(i)));

/** The little device that wakes you up. Its screen shows the problem, then how it's going. */
export function Pager({ message, metric, state, seconds, commands, children }: { message: string; metric: string; state: PagerState; seconds: number; commands: number; children?: ReactNode }) {
  const { time, text } = readPager(message);
  return (
    <div className={styles.pager} data-state={state}>
      <i className={styles.led} aria-hidden="true" />
      <div className={styles.screen}>
        {state === "ringing" ? (
          <>
            {time && <p className={styles.time}>{time}</p>}
            <p>{text}</p>
          </>
        ) : (
          <>
            <p className={styles.row}>
              <span>{metric}</span>
              <span>{state === "fixed" ? "none" : "a lot"}</span>
            </p>
            <Bars fixed={state === "fixed"} />
            <p className={styles.row}>
              <span>{clock(seconds)}</span>
              <span>
                {commands} {commands === 1 ? "command" : "commands"}
              </span>
            </p>
          </>
        )}
      </div>
      {children}
    </div>
  );
}

function Bars({ fixed }: { fixed: boolean }) {
  const [bars, setBars] = useState(START);
  const still = useMedia(LESS_MOTION);

  useEffect(() => {
    if (still !== false) return;
    let n = COUNT;
    const timer = setInterval(() => setBars((now) => [...now.slice(1), fixed ? low(++n) : high(++n)]), 420);
    return () => clearInterval(timer);
  }, [fixed, still]);

  const shown = still && fixed ? bars.map((_, i) => low(i)) : bars;
  return (
    <div className={styles.bars} aria-hidden="true">
      {shown.map((height, i) => (
        <i key={i} style={{ height: `${height}%` }} />
      ))}
    </div>
  );
}
