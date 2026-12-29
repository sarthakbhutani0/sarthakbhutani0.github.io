import { describe, expect, it } from "vitest";
import { isSafeHref } from "../../src/lib/href.ts";
import { plainText, readingTime, renderMarkdown } from "../../src/lib/markdown.ts";

const html = (source: string) => renderMarkdown(source).html;

describe("markdown", () => {
  it.each([
    ["script tags", "<script>alert(1)</script>"],
    ["event handlers", '<img src="x" onerror="alert(1)">'],
    ["javascript links", "[click](javascript:alert(1))"],
    ["encoded javascript links", "[click](java&#115;cript:alert(1))"],
    ["data links", "[click](data:text/html;base64,PHNjcmlwdD4=)"],
    ["frames", '<iframe src="https://example.com"></iframe>'],
    ["styles", '<p style="position:fixed">x</p>'],
  ])("removes %s", (_name, source) => {
    expect(html(source)).not.toMatch(/<script|onerror|javascript:|data:text|<iframe|style=/i);
  });

  it("gives headings ids and lists the second-level ones", () => {
    const { html, headings } = renderMarkdown("# Title\n\n## Check the *lock*\n\n### Detail\n\n## Check the lock");
    expect(headings).toEqual([
      { id: "title", text: "Title" },
      { id: "check-the-lock", text: "Check the lock" },
      { id: "check-the-lock-1", text: "Check the lock" },
    ]);
    expect(html).not.toContain("<h1");
  });

  it("highlights code when the language is named, and leaves other code alone", () => {
    expect(html("```bash\nkubectl get pods # all\n```")).toContain("hljs-comment");
    expect(html("```\nplain\n```")).not.toContain("hljs-");
  });

  it("wraps tables so they can scroll on a phone", () => {
    expect(html("| a | b |\n|---|---|\n| 1 | 2 |")).toMatch(/<div class="table" tabindex="0"><table>/);
  });

  it("keeps the place of an uploaded picture free, because its name says how large it is", () => {
    expect(html("![A rack](https://x.supabase.co/media/rack-1a2b3c-1800x1350.webp)")).toMatch(/width="1800" height="1350"/);
    expect(html("![A rack](/media/rack.webp)")).not.toContain("width=");
  });

  it("opens other sites safely and loads images late", () => {
    expect(html("[x](https://example.com)")).toContain('rel="noopener"');
    expect(html("![a](/media/a.png)")).toContain('loading="lazy"');
  });

  it("reduces a text to its words", () => {
    expect(plainText("## Two *ways*\n\n- `kubectl get` it\n- <b>or</b> [ask](/ask/)\n\n```bash\nls -la\n```")).toBe("Two ways kubectl get it or ask ls -la");
  });

  it("estimates reading time", () => {
    expect(readingTime("")).toBe(1);
    expect(readingTime("word ".repeat(1100))).toBe(5);
  });
});

describe("links an editor can enter", () => {
  it.each(["https://example.com", "mailto:a@example.com", "/resume/", "#contact"])("allows %s", (href) => expect(isSafeHref(href)).toBe(true));
  it.each(["javascript:alert(1)", "//evil.example", "data:text/html,x", "example.com", ""])("refuses %j", (href) => expect(isSafeHref(href)).toBe(false));
});
