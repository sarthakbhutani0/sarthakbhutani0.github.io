import { expect, it } from "vitest";
import { careerOf } from "../../src/lib/career.ts";
import type { Certification, Experience } from "../../src/lib/content/schema.ts";

const job = (label: string, started_on: string, ended_on: string | null, kind = "job") => ({ label, started_on, ended_on, kind }) as Experience;
const cert = (short_name: string, issued_on: string | null) => ({ short_name, issued_on }) as Certification;
const names = (months: ReturnType<typeof careerOf>) => months.map(({ id, job, side }) => `${id} ${job?.label ?? "-"}${side ? `+${side.label}` : ""}`);

it("has one bar for every month since the first job, also for those without one", () => {
  expect(names(careerOf([job("New", "2024-02-15", null), job("Old", "2023-10-01", "2023-12-31")], [], "2024-03-02"))).toEqual([
    "2023-10 Old", "2023-11 Old", "2023-12 Old", "2024-01 -", "2024-02 New", "2024-03 New",
  ]);
});

it("counts the month of a change for the new job, and shows freelance work next to it", () => {
  const jobs = [job("New", "2024-03-01", null), job("Old", "2024-01-01", "2024-03-31"), job("Own", "2024-02-01", null, "freelance")];
  expect(names(careerOf(jobs, [], "2024-04-01"))).toEqual(["2024-01 Old", "2024-02 Old+Own", "2024-03 New+Own", "2024-04 New+Own"]);
});

it("shows freelance work alone when there's nothing else", () => {
  expect(names(careerOf([job("Own", "2024-01-01", null, "freelance")], [], "2024-01-31"))).toEqual(["2024-01 Own"]);
});

it("knows in which month an exam was passed, and forgets nobody who hasn't passed one yet", () => {
  const months = careerOf([job("Old", "2024-01-01", null)], [cert("CKA", "2024-02-10"), cert("CKS", null)], "2024-02-20");
  expect(months.map(({ passed }) => passed.map((c) => c.short_name))).toEqual([[], ["CKA"]]);
  expect(careerOf([], [], "2024-02-20")).toEqual([]);
});
