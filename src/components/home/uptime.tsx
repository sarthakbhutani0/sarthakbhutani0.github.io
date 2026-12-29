"use client";

import { useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useContent } from "@/components/content-provider";
import { Tint } from "@/components/module/module";
import { AREA_COLOURS } from "@/lib/areas";
import { careerOf } from "@/lib/career";
import type { Experience } from "@/lib/content/schema";
import { monthYear } from "@/lib/dates";
import { jobAnchor } from "@/lib/slug";
import styles from "./uptime.module.css";

const colourOf = (job: Experience | null) => (job ? AREA_COLOURS[job.area] : "transparent");

/** What a status page shows for a service, for a career: one bar a month, in the colour of the job. */
export function Uptime() {
  const { experience, certifications, as_of } = useContent();
  const months = useMemo(() => careerOf(experience, certifications, as_of), [experience, certifications, as_of]);
  const [at, setAt] = useState<number | null>(null);
  const bars = useRef<HTMLDivElement>(null);
  if (!months.length) return null;

  const point = (event: PointerEvent) => {
    const { left, width } = bars.current!.getBoundingClientRect();
    setAt(Math.max(0, Math.min(months.length - 1, Math.floor(((event.clientX - left) / width) * months.length))));
  };
  const month = at === null ? null : months[at]!;
  const oldestFirst = [...experience].sort((a, b) => a.started_on.localeCompare(b.started_on));

  return (
    <div className={styles.uptime}>
      <p className={styles.head}>
        <b>Uptime</b>
        <span>{months.length} months, one bar each. A dot is an exam.</span>
      </p>
      {/* Everything the bars say is in the lists further down. This is the short version, for the eye. */}
      <div className={styles.bars} ref={bars} onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)} aria-hidden="true">
        {months.map(({ id, job, side, passed }, i) => (
          <i key={id} data-side={side ? "" : undefined} data-passed={passed.length ? "" : undefined} data-at={i === at ? "" : undefined} style={{ "--tint": colourOf(job), "--side": colourOf(side), "--n": i } as CSSProperties} />
        ))}
        {month && (
          <p className={styles.says} style={{ "--at": `${((at! + 0.5) / months.length) * 100}%` } as CSSProperties}>
            <b>{monthYear(`${month.id}-01`)}</b>
            {month.job?.label ?? "Between two jobs"}
            {month.passed.length > 0 && <span>Passed {month.passed.map((cert) => cert.short_name).join(" and ")}</span>}
          </p>
        )}
      </div>
      <ul className={styles.jobs}>
        {oldestFirst.map((job) => (
          <li key={job.id}>
            <a href={`#${jobAnchor(job.label)}`}>
              <Tint color={AREA_COLOURS[job.area]} />
              {job.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
