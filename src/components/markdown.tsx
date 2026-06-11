import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A tiny, dependency-free Markdown renderer covering the subset used by the
 * CMS: headings, paragraphs, lists, blockquotes, fenced code blocks, and
 * inline bold / italic / code / links. Output is built from React elements,
 * never raw HTML, so user content is safe by construction.
 */

const INLINE_PATTERN =
  /(\*\*([^*]+)\*\*)|(\*([^*]+)\*)|(`([^`]+)`)|(\[([^\]]+)\]\(((?:https?:\/\/|\/|#)[^\s)]*)\))/g;

function parseInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = new RegExp(INLINE_PATTERN.source, "g");
  let last = 0;
  let i = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const key = `${keyPrefix}-${i++}`;
    if (match[2] !== undefined) {
      nodes.push(<strong key={key}>{match[2]}</strong>);
    } else if (match[4] !== undefined) {
      nodes.push(<em key={key}>{match[4]}</em>);
    } else if (match[6] !== undefined) {
      nodes.push(
        <code key={key} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em]">
          {match[6]}
        </code>
      );
    } else if (match[8] !== undefined) {
      const href = match[9];
      const external = href.startsWith("http");
      nodes.push(
        <a
          key={key}
          href={href}
          target={external ? "_blank" : undefined}
          rel={external ? "noopener noreferrer" : undefined}
          className="font-medium text-accent underline-offset-4 hover:underline"
        >
          {match[8]}
        </a>
      );
    }
    last = pattern.lastIndex;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

type Segment = { type: "code"; lang: string; body: string } | { type: "text"; body: string };

function splitFences(content: string): Segment[] {
  const segments: Segment[] = [];
  const fence = /```(\w*)\n([\s\S]*?)```/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = fence.exec(content))) {
    if (match.index > last) segments.push({ type: "text", body: content.slice(last, match.index) });
    segments.push({ type: "code", lang: match[1], body: match[2].replace(/\n$/, "") });
    last = fence.lastIndex;
  }
  if (last < content.length) segments.push({ type: "text", body: content.slice(last) });
  return segments;
}

function renderTextSegment(body: string, keyPrefix: string): ReactNode[] {
  const blocks = body.replace(/\r\n/g, "\n").split(/\n{2,}/);
  const out: ReactNode[] = [];

  blocks.forEach((block, bi) => {
    const trimmed = block.trim();
    if (!trimmed) return;
    const key = `${keyPrefix}-b${bi}`;
    const lines = trimmed.split("\n");

    if (/^#{1,3}\s/.test(trimmed)) {
      const level = trimmed.match(/^(#{1,3})\s/)![1].length;
      const text = trimmed.replace(/^#{1,3}\s+/, "");
      if (level === 1) {
        out.push(
          <h2 key={key} className="text-2xl font-bold tracking-tight">
            {parseInline(text, key)}
          </h2>
        );
      } else if (level === 2) {
        out.push(
          <h3 key={key} className="text-xl font-semibold tracking-tight">
            {parseInline(text, key)}
          </h3>
        );
      } else {
        out.push(
          <h4 key={key} className="text-lg font-semibold">
            {parseInline(text, key)}
          </h4>
        );
      }
      return;
    }

    if (lines.every((l) => /^[-*]\s/.test(l.trim()))) {
      out.push(
        <ul key={key} className="ml-1 list-inside list-disc space-y-1.5 marker:text-accent">
          {lines.map((l, li) => (
            <li key={`${key}-${li}`}>{parseInline(l.trim().replace(/^[-*]\s+/, ""), `${key}-${li}`)}</li>
          ))}
        </ul>
      );
      return;
    }

    if (lines.every((l) => /^\d+\.\s/.test(l.trim()))) {
      out.push(
        <ol key={key} className="ml-1 list-inside list-decimal space-y-1.5 marker:text-accent">
          {lines.map((l, li) => (
            <li key={`${key}-${li}`}>{parseInline(l.trim().replace(/^\d+\.\s+/, ""), `${key}-${li}`)}</li>
          ))}
        </ol>
      );
      return;
    }

    if (lines.every((l) => l.trim().startsWith(">"))) {
      const text = lines.map((l) => l.trim().replace(/^>\s?/, "")).join(" ");
      out.push(
        <blockquote key={key} className="border-l-2 border-accent pl-4 italic text-muted-foreground">
          {parseInline(text, key)}
        </blockquote>
      );
      return;
    }

    out.push(
      <p key={key}>
        {lines.map((line, li) => (
          <Fragment key={`${key}-${li}`}>
            {li > 0 && <br />}
            {parseInline(line, `${key}-${li}`)}
          </Fragment>
        ))}
      </p>
    );
  });

  return out;
}

export function Markdown({ content, className }: { content: string; className?: string }) {
  const segments = splitFences(content);
  return (
    <div className={cn("space-y-4 leading-relaxed", className)}>
      {segments.map((seg, si) =>
        seg.type === "code" ? (
          <pre
            key={`code-${si}`}
            className="overflow-x-auto rounded-xl border border-border bg-muted p-4 font-mono text-sm"
          >
            <code>{seg.body}</code>
          </pre>
        ) : (
          <Fragment key={`text-${si}`}>{renderTextSegment(seg.body, `s${si}`)}</Fragment>
        )
      )}
    </div>
  );
}
