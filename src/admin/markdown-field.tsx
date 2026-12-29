"use client";

import { useDeferredValue, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Bold, CircleHelp, Code, Heading, Image as Picture, Italic, Link as LinkIcon, List, Maximize2, Minimize2, Quote, Table } from "@/components/icons";
import styles from "./admin.module.css";
import { messageOf } from "./db";
import { MediaDialog, upload } from "./media";
import { count, wordCount } from "./text";

interface Props {
  value: string;
  label: string;
  outlines?: Record<string, string>;
  onChange: (next: string) => void;
  shared: { id: string; "aria-describedby": string | undefined; "aria-invalid": boolean | undefined; maxLength: number | undefined };
}

type Edit = { kind: "wrap"; before: string; after: string; blank: string } | { kind: "lines"; mark: string } | { kind: "insert"; text: string };

const TABLE = "\n| One | Two |\n| --- | --- |\n| | |\n";
const EDITS = {
  heading: { label: "Heading", icon: Heading, edit: { kind: "lines", mark: "## " } },
  bold: { label: "Bold", icon: Bold, key: "b", edit: { kind: "wrap", before: "**", after: "**", blank: "bold text" } },
  italic: { label: "Italic", icon: Italic, key: "i", edit: { kind: "wrap", before: "_", after: "_", blank: "text" } },
  link: { label: "Link", icon: LinkIcon, edit: { kind: "wrap", before: "[", after: "](https://)", blank: "words" } },
  list: { label: "List", icon: List, edit: { kind: "lines", mark: "- " } },
  quote: { label: "Quote", icon: Quote, edit: { kind: "lines", mark: "> " } },
  table: { label: "Table", icon: Table, edit: { kind: "insert", text: TABLE } },
} satisfies Record<string, { label: string; icon: typeof Bold; key?: string; edit: Edit }>;

/** A box to write in, with buttons for people who don't know Markdown and a big mode for longer texts. */
export function MarkdownField({ value, label, outlines, onChange, shared }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState(false);
  const [big, setBig] = useState(false);
  const [help, setHelp] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [note, setNote] = useState("");
  const words = wordCount(value);

  // The rest of the form is still there behind the big mode, so the focus has to stay in front.
  useEffect(() => {
    if (!big) return;
    const stay = (event: FocusEvent) => {
      const target = event.target as Element;
      if (!root.current?.contains(target) && !target.closest("dialog")) box.current?.focus();
    };
    const leave = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) setBig(false);
    };
    document.addEventListener("focusin", stay);
    document.addEventListener("keydown", leave);
    box.current?.focus();
    return () => {
      document.removeEventListener("focusin", stay);
      document.removeEventListener("keydown", leave);
    };
  }, [big]);

  /** Types into the box the way a person would, so Undo still works. */
  const type = (text: string, selectFrom = text.length, selectTo = selectFrom) => {
    const area = box.current!;
    area.focus();
    const start = area.selectionStart;
    if (!document.execCommand("insertText", false, text)) {
      area.setRangeText(text, area.selectionStart, area.selectionEnd, "end");
      onChange(area.value);
    }
    area.setSelectionRange(start + selectFrom, start + selectTo);
  };

  const apply = (edit: Edit) => {
    const area = box.current!;
    if (edit.kind === "insert") return type(edit.text);
    if (edit.kind === "wrap") {
      const chosen = area.value.slice(area.selectionStart, area.selectionEnd) || edit.blank;
      type(edit.before + chosen + edit.after, edit.before.length, edit.before.length + chosen.length);
      return;
    }
    const start = area.value.slice(0, area.selectionStart).lastIndexOf("\n") + 1;
    const lines = area.value.slice(start, Math.max(area.selectionEnd, start)).split("\n");
    const marked = lines.every((line) => line.startsWith(edit.mark));
    area.setSelectionRange(start, Math.max(area.selectionEnd, start));
    type(lines.map((line) => (marked ? line.slice(edit.mark.length) : edit.mark + line)).join("\n"));
  };

  const code = () => {
    const area = box.current!;
    const chosen = area.value.slice(area.selectionStart, area.selectionEnd);
    if (chosen && !chosen.includes("\n")) return apply({ kind: "wrap", before: "`", after: "`", blank: "" });
    const opening = `${area.selectionStart > 0 && area.value[area.selectionStart - 1] !== "\n" ? "\n\n" : ""}\`\`\`bash\n`;
    type(`${opening}${chosen}\n\`\`\`\n`, opening.length, opening.length + chosen.length);
  };

  /** Leaves the description selected, because a picture needs one. */
  const addPicture = (url: string) => type(`![Describe the picture](${url})\n`, 2, 22);

  /** Pictures are uploaded. A Markdown file, such as an export from Notion, is typed in. */
  const addFiles = async (files: File[]) => {
    for (const file of files) {
      if (/\.(md|markdown|txt)$/i.test(file.name)) {
        type((await file.text()).replace(/\r\n/g, "\n"));
        continue;
      }
      setNote(`Uploading ${file.name}`);
      try {
        addPicture(await upload(file));
        setNote("");
      } catch (error) {
        setNote(messageOf(error));
      }
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
    const match = Object.values(EDITS).find((tool) => "key" in tool && tool.key === event.key.toLowerCase());
    if (!match) return;
    event.preventDefault();
    apply(match.edit);
  };

  return (
    <div ref={root} className={styles.markdown} data-big={big || undefined}>
      <div className={styles.toolbar} role="toolbar" aria-label="Formatting">
        {(!preview || big) && (
          <>
            {Object.values(EDITS).map(({ label: name, icon: Icon, edit }) => (
              <button key={name} type="button" className={styles.icon} title={name} aria-label={name} onClick={() => apply(edit)}>
                <Icon size={18} aria-hidden="true" />
              </button>
            ))}
            <button type="button" className={styles.icon} title="Code" aria-label="Code" onClick={code}>
              <Code size={18} aria-hidden="true" />
            </button>
            <button type="button" className={styles.icon} title="Picture" aria-label="Picture" onClick={() => setChoosing(true)}>
              <Picture size={18} aria-hidden="true" />
            </button>
            <button type="button" className={styles.icon} title="How to write it" aria-label="How to write it" aria-expanded={help} onClick={() => setHelp(!help)}>
              <CircleHelp size={18} aria-hidden="true" />
            </button>
          </>
        )}
        <div className={styles.tabs}>
          {!big && (
            <>
              <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)}>
                Write
              </button>
              <button type="button" aria-pressed={preview} onClick={() => setPreview(true)}>
                Preview
              </button>
            </>
          )}
          <button type="button" onClick={() => (setPreview(false), setBig(!big))}>
            {big ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
            {big ? "Done" : "Full page"}
          </button>
        </div>
      </div>
      {help && (!preview || big) && <Help />}
      {outlines && value === "" && (!preview || big) && (
        <div className={styles.outlines}>
          Not sure how to start?
          {Object.entries(outlines).map(([name, text]) => (
            <button
              key={name}
              type="button"
              onClick={() => {
                type(text, text.indexOf("\n\n") + 2);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      {(!preview || big) && (
        <textarea
          ref={box}
          spellCheck
          aria-label={big ? label : undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          onPaste={(event) => {
            if (event.clipboardData.files.length === 0) return;
            event.preventDefault();
            void addFiles([...event.clipboardData.files]);
          }}
          onDrop={(event) => {
            if (event.dataTransfer.files.length === 0) return;
            event.preventDefault();
            void addFiles([...event.dataTransfer.files]);
          }}
          {...shared}
        />
      )}
      {(preview || big) && <Preview source={value} />}
      <p role="status" className={`${styles.help} ${styles.count}`}>
        {note || (words > 0 ? `${count(words, "word")}, ${words < 220 ? "under a minute" : `about ${Math.round(words / 220)} min`} to read` : "You can drop pictures in here, or a Markdown file, such as an export from Notion.")}
      </p>
      {choosing && (
        <MediaDialog
          accept="image"
          onClose={() => setChoosing(false)}
          onChoose={(url) => {
            setChoosing(false);
            // Wait for the dialog to give the focus back.
            requestAnimationFrame(() => addPicture(url));
          }}
        />
      )}
    </div>
  );
}

const EXAMPLES: [string, string][] = [
  ["## A heading", "Starts a new part"],
  ["**bold** and _italic_", "Use bold for the one thing people must not miss"],
  ["[words](/blog/)", "A link. Pages of your own site start with /"],
  ["- one\n- two", "A list. Use 1. and 2. when the order matters"],
  ["`kubectl get pods`", "A command in the middle of a sentence"],
  ["```bash\ndf -h\n```", "A block of code. The word after the marks is the language: bash, yaml, python, text"],
  ["> a sentence", "Something worth setting apart"],
];

const Help = () => (
  <dl className={styles.examples}>
    {EXAMPLES.map(([example, what]) => (
      <div key={example}>
        <dt>
          <code>{example}</code>
        </dt>
        <dd>{what}</dd>
      </div>
    ))}
  </dl>
);

/** The same renderer the site uses, so what you see is what visitors get. */
function Preview({ source }: { source: string }) {
  const [html, setHtml] = useState<string | null>(null);
  const deferred = useDeferredValue(source);

  useEffect(() => {
    let current = true;
    void import("@/lib/markdown").then(({ renderMarkdown }) => current && setHtml(renderMarkdown(deferred).html));
    return () => {
      current = false;
    };
  }, [deferred]);

  if (html === null) return <div className={styles.preview} />;
  return html === "" ? (
    <div className={styles.preview}>
      <p className={styles.help}>Nothing written yet.</p>
    </div>
  ) : (
    <div className={`prose ${styles.preview}`} dangerouslySetInnerHTML={{ __html: html }} />
  );
}
