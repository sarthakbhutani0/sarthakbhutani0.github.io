import { expect, it } from "vitest";
import { addDays, clock, duration, fullDate, period, years } from "../../src/lib/dates.ts";

it("writes dates in full, without time zone drift", () => {
  expect(fullDate("2028-02-03")).toBe("3 February 2028");
  expect(period("2022-03-01", "2026-03-31")).toBe("March 2022 to March 2026");
  expect(period("2026-03-01", null)).toBe("Since March 2026");
});

it("rounds durations the way people say them", () => {
  expect(duration("2022-03-01", "2026-03-31")).toBe("4 years");
  expect(duration("2019-06-01", "2022-03-31")).toBe("2 years 10 months");
  expect(duration("2018-09-01", "2019-05-31")).toBe("9 months");
  expect(duration("2026-12-01", "2026-12-28")).toBe("1 month");
});

it("gives only years for work without exact dates", () => {
  expect(years("2025-01-01", null)).toBe("Since 2025");
  expect(years("2025-01-01", "2025-11-30")).toBe("2025");
  expect(years("2025-01-01", "2026-06-30")).toBe("2025 to 2026");
});

it("shows seconds as a clock", () => {
  expect(clock(42)).toBe("00:42");
  expect(clock(725)).toBe("12:05");
});

it("counts days across months, leap years and clock changes", () => {
  expect(addDays("2026-12-28", 5)).toBe("2027-01-02");
  expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
  expect(addDays("2026-03-30T23:30:00Z", -2)).toBe("2026-03-28");
});
