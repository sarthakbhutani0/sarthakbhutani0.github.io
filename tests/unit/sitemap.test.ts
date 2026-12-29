import { expect, it } from "vitest";
import { changedSince, readSitemap } from "../../scripts/lib/sitemap.ts";
import { linksIn } from "../../src/lib/links.ts";

const pages = readSitemap(`<?xml version="1.0"?><urlset>
  <url><loc>https://example.com/</loc><lastmod>2026-05-02T10:00:00+00:00</lastmod></url>
  <url><loc>https://example.com/resume/</loc></url>
  <url><loc>https://example.com/blog/?a=1&amp;b=2</loc><lastmod>2026-05-01T10:00:00.000Z</lastmod></url>
</urlset>`);

it("reads a sitemap", () => {
  expect(pages.map((page) => page.url)).toEqual(["https://example.com/", "https://example.com/resume/", "https://example.com/blog/?a=1&b=2"]);
  expect(pages[1]!.changed).toBeNull();
});

it("knows which pages changed since the last build, however the time is written", () => {
  expect(changedSince(pages, "2026-05-02T11:30:00+05:30")).toEqual(["https://example.com/"]);
  expect(changedSince(pages, "2026-05-02T10:00:00.000Z")).toEqual([]);
  expect(changedSince(pages, "")).toHaveLength(3);
});

it("finds links in a text, but not in its examples", () => {
  const text = "A [link](https://a.example/x), ![ A rack ](/media/a.webp \"title\") and `[no](https://b.example)`.\n\n```md\n[no](https://c.example)\n```\n";
  expect(linksIn(text)).toEqual([
    { picture: false, words: "link", url: "https://a.example/x" },
    { picture: true, words: "A rack", url: "/media/a.webp" },
  ]);
});
