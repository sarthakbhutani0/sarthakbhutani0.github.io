/**
 * Markdown to HTML, with the same result in the build, the admin preview and the browser.
 * Raw HTML in the source is dropped and the rest is sanitised, so nothing typed into a post
 * can run as code. Highlighting comes last and only adds classes to code samples.
 */
import type { Element, Root } from "hast";
import rehypeHighlight from "rehype-highlight";
import rehypeSanitize from "rehype-sanitize";
import rehypeSlug from "rehype-slug";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { SKIP, visit } from "unist-util-visit";
import type { VFile } from "vfile";
import { isExternal } from "./href.ts";
import { sizeIn } from "./pictures.ts";
import { local } from "./site.ts";

export interface Heading {
  id: string;
  text: string;
}

export interface Rendered {
  html: string;
  /** Second-level headings, for the "On this page" list. */
  headings: Heading[];
}

const textOf = (node: Element): string =>
  node.children.map((child) => (child.type === "text" ? child.value : child.type === "element" ? textOf(child) : "")).join("");

/** Fits the output to this site: base path on local links, lazy images, tables that can scroll. */
function rehypeSite() {
  return (tree: Root, file: VFile) => {
    const headings: Heading[] = [];
    visit(tree, "element", (node, index, parent) => {
      const { properties } = node;
      switch (node.tagName) {
        case "a":
          if (typeof properties.href !== "string") break;
          if (isExternal(properties.href)) properties.rel = ["noopener"];
          properties.href = local(properties.href);
          break;
        case "img":
          if (typeof properties.src === "string") Object.assign(properties, sizeIn(properties.src), { src: local(properties.src) });
          properties.loading = "lazy";
          properties.decoding = "async";
          break;
        case "h1":
          // The page title is the only first-level heading.
          node.tagName = "h2";
        // falls through
        case "h2":
          headings.push({ id: String(properties.id), text: textOf(node) });
          break;
        case "pre":
          // Lets keyboard users scroll a long line.
          properties.tabIndex = 0;
          break;
        case "table":
          if (!parent || index === undefined) break;
          parent.children[index] = { type: "element", tagName: "div", properties: { className: ["table"], tabIndex: 0 }, children: [node] };
          return SKIP;
      }
    });
    file.data.headings = headings;
  };
}

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype)
  .use(rehypeSanitize)
  .use(rehypeSlug)
  .use(rehypeSite)
  .use(rehypeHighlight, { detect: false })
  .use(rehypeStringify);

export function renderMarkdown(source: string): Rendered {
  const file = processor.processSync(source);
  return { html: String(file), headings: (file.data.headings as Heading[]) ?? [] };
}

const WORDS_BETWEEN = new Set(["paragraph", "heading", "listItem", "tableCell", "code", "blockquote", "break"]);

/** Only the words, for the search index and for descriptions. */
export function plainText(source: string): string {
  let words = "";
  const read = (node: { type: string; value?: string; children?: unknown[] }) => {
    if (node.type === "html") return;
    if (WORDS_BETWEEN.has(node.type)) words += " ";
    words += node.value ?? "";
    for (const child of node.children ?? []) read(child as typeof node);
  };
  read(unified().use(remarkParse).use(remarkGfm).parse(source));
  return words.replace(/\s+/g, " ").trim();
}

/** Minutes to read, at 220 words a minute. Never less than one. */
export function readingTime(source: string): number {
  return Math.max(1, Math.round(source.split(/\s+/).filter(Boolean).length / 220));
}
