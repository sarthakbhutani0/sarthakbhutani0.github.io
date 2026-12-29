/** The career as a row of months, for the bars at the top of the home page. */
import type { Certification, Experience } from "./content/schema.ts";

export interface Month {
  /** "2024-03" */
  id: string;
  /** What paid the rent that month. In a month between two jobs it's the new one. */
  job: Experience | null;
  /** And what ran next to it. */
  side: Experience | null;
  passed: Certification[];
}

const monthOf = (date: string) => date.slice(0, 7);

/** From the first job to today, with nothing left out: a month without a job is a month without a job. */
export function careerOf(experience: Experience[], certifications: Certification[], today: string): Month[] {
  const first = experience.map((job) => monthOf(job.started_on)).sort()[0];
  if (!first) return [];
  const newestFirst = [...experience].sort((a, b) => b.started_on.localeCompare(a.started_on));
  const months: Month[] = [];
  for (let [year, month] = first.split("-").map(Number) as [number, number]; ; month === 12 ? (year++, (month = 1)) : month++) {
    const id = `${year}-${String(month).padStart(2, "0")}`;
    if (id > monthOf(today)) return months;
    const running = newestFirst.filter((job) => monthOf(job.started_on) <= id && id <= monthOf(job.ended_on ?? today));
    const job = running.find(({ kind }) => kind === "job") ?? running[0] ?? null;
    months.push({
      id,
      job,
      side: running.find((other) => other.kind !== "job" && other !== job) ?? null,
      passed: certifications.filter((cert) => cert.issued_on && monthOf(cert.issued_on) === id),
    });
  }
}
