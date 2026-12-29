/**
 * Dates are plain "YYYY-MM-DD" strings and are never turned into local time, so a
 * certificate that expires on the 3rd says so everywhere, whatever the time zone.
 */
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

function parts(day: string): { year: number; month: number; date: number } {
  const [year, month, date] = day.slice(0, 10).split("-").map(Number);
  if (!year || !month || !date) throw new Error(`Not a date: ${day}`);
  return { year, month, date };
}

/** Months since year 0, for differences between two dates. */
export function monthIndex(day: string): number {
  const { year, month } = parts(day);
  return year * 12 + month - 1;
}

/** "March 2022" */
export function monthYear(day: string): string {
  const { year, month } = parts(day);
  return `${MONTHS[month - 1]} ${year}`;
}

/** "Mar 2022" */
export function shortMonthYear(day: string): string {
  const { year, month } = parts(day);
  return `${MONTHS[month - 1]!.slice(0, 3)} ${year}`;
}

/** "3 February 2028" */
export function fullDate(day: string): string {
  const { year, month, date } = parts(day);
  return `${date} ${MONTHS[month - 1]} ${year}`;
}

/** "3 Feb 2028" */
export function shortDate(day: string): string {
  const { year, month, date } = parts(day);
  return `${date} ${MONTHS[month - 1]!.slice(0, 3)} ${year}`;
}

/** "March 2022 to March 2026", or "Since March 2026" for a current role. */
export function period(from: string, to: string | null): string {
  return to ? `${monthYear(from)} to ${monthYear(to)}` : `Since ${monthYear(from)}`;
}

/** "4 years", "2 years 9 months". Counts both the first and the last month. */
export function duration(from: string, to: string): string {
  const total = Math.max(1, monthIndex(to) - monthIndex(from) + 1);
  // A job that starts and ends in the same calendar month of different years is whole years.
  const months = total % 12 === 1 && total > 12 ? total - 1 : total;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  return [years && unit(years, "year"), rest && unit(rest, "month")].filter(Boolean).join(" ");
}

/** "2025", "2025 to 2026" or "Since 2025", for work that has no exact dates to give. */
export function years(from: string, to: string | null): string {
  if (!to) return `Since ${parts(from).year}`;
  return parts(from).year === parts(to).year ? String(parts(from).year) : `${parts(from).year} to ${parts(to).year}`;
}

/** "00:42", "12:05" */
export const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** The day a number of days after another, or before it for a negative number. */
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(day.slice(0, 10)) + days * 86_400_000).toISOString().slice(0, 10);
}

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}
