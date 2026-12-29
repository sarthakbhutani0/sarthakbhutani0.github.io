import { expect, it } from "vitest";
import { z } from "zod";
import { fieldErrors, fileSize, fromLocalInput, roundUp, toLocalInput } from "../../src/admin/text.ts";
import { slugify } from "../../src/lib/slug.ts";

it("makes an address out of a title", () => {
  expect(slugify("Why an EKS pod is stuck")).toBe("why-an-eks-pod-is-stuck");
  expect(slugify("  It’s down: café’s DNS, again! ")).toBe("its-down-cafes-dns-again");
  expect(slugify("कुबेरनेट्स")).toBe("");
});

it("keeps a moment the same through the date field", () => {
  const moment = "2027-03-28T09:15:00.000Z";
  expect(fromLocalInput(toLocalInput(moment))).toBe(moment);
  expect(toLocalInput(null)).toBe("");
  expect(fromLocalInput("")).toBeNull();
});

it("picks a chart's top value above the data, with a whole number half way up", () => {
  for (let n = 0; n <= 3000; n++) {
    expect(roundUp(n)).toBeGreaterThanOrEqual(n);
    expect(roundUp(n) % 2).toBe(0);
    if (n > 4) expect(roundUp(n)).toBeLessThanOrEqual(n * 2);
  }
});

it("writes file sizes", () => {
  expect([200, 48_300, 2_460_000].map(fileSize)).toEqual(["1 KB", "48 KB", "2.5 MB"]);
});

it("says what is wrong with a field, once per field", () => {
  const schema = z.object({ title: z.string().max(5), tags: z.array(z.string().max(3)), year: z.number() });
  const { error } = schema.safeParse({ title: "Too long", tags: ["ok", "much too long", "also too long"] });
  expect(fieldErrors(error!)).toEqual({
    title: "Keep this to 5 characters",
    tags: "Item 2: Keep this to 3 characters",
    year: "Required",
  });
});

it("never answers in the schema's own language", () => {
  const schema = z.object({ year: z.int().min(1950), stars: z.int(), day: z.iso.date(), hints: z.array(z.string()).min(1), name: z.string().min(1, "Required") });
  const { error } = schema.safeParse({ year: 19, stars: 2.5, day: "", hints: [], name: "" });
  expect(fieldErrors(error!)).toEqual({
    year: "Use 1950 or more",
    stars: "Use a whole number",
    day: "Pick a date",
    hints: "Add at least 1",
    name: "Required",
  });
});
