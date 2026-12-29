import { describe, expect, it } from "vitest";
import { find, fold, marked, type Doc } from "../../src/lib/search.ts";

const doc = (kind: string, title: string, more: Partial<Doc> = {}): Doc => ({ kind, title, url: `/${title}/`, summary: "", ...more });

const docs = [
  doc("Area", "Infrastructure", { summary: "Kubernetes and Linux" }),
  doc("Article", "Your EKS pod is stuck in Pending", { url: "/blog/pending/", summary: "It wants more than any node has" }),
  doc("Article", "Two Terraforms, one state file", { url: "/blog/lock/", words: "terraform aws" }),
  doc("Skill", "Terraform", { summary: "Every AWS account I touch" }),
  doc("Skill", "Kubernetes"),
  doc("Skill", "kube-vip"),
  doc("Page", "Résumé"),
];
const titles = (typed: string, bodies = {}) => find(docs, typed, bodies).map((found) => found.title);

describe("the search", () => {
  it("puts the thing with that exact name first", () => {
    expect(titles("terraform")).toEqual(["Terraform", "Two Terraforms, one state file"]);
  });

  it("wants every word, in any order", () => {
    expect(titles("pending eks")).toEqual(["Your EKS pod is stuck in Pending"]);
    expect(titles("pending azure")).toEqual([]);
  });

  it("matches the start of words, so two letters don't find everything", () => {
    expect(titles("ku")).toEqual(["Kubernetes", "kube-vip", "Infrastructure"]);
    expect(titles("form")).toEqual(["Two Terraforms, one state file", "Terraform"]);
    expect(titles("  ")).toEqual([]);
  });

  it("knows what people type for short", () => {
    expect(titles("k8s")).toContain("Kubernetes");
    expect(titles("resume")).toEqual(["Résumé"]);
  });

  it("finds words inside a post and shows the piece they were in", () => {
    const bodies = { "/blog/pending/": `${"Nothing to see here. ".repeat(10)}The scheduler writes FailedScheduling in the events, so read them first. ${"More text. ".repeat(20)}` };
    const [found] = find(docs, "failedscheduling", bodies);
    expect(found!.title).toBe("Your EKS pod is stuck in Pending");
    expect(found!.piece).toMatch(/^… .*FailedScheduling.* …$/);
    expect(found!.piece!.length).toBeLessThan(150);
  });

  it("doesn't let one kind crowd out the rest", () => {
    const crowd = [...Array.from({ length: 30 }, (_, i) => doc("Skill", `Cisco thing ${i}`)), doc("Article", "Auditing a switch", { summary: "A Cisco one" })];
    const found = find(crowd, "cisco", {}, 12);
    expect(found).toHaveLength(12);
    expect(found.map(({ kind }) => kind)).toContain("Article");
  });

  it("marks what matched, accents or not", () => {
    expect(marked("Résumé", "resu")).toEqual([{ text: "Résu", hit: true }, { text: "mé", hit: false }]);
    expect(marked("Terraform state", "state")).toEqual([{ text: "Terraform ", hit: false }, { text: "state", hit: true }]);
    expect(fold("Résumé")).toBe("resume");
  });
});
