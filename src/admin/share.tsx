"use client";

import { useState } from "react";
import { Check, Copy } from "@/components/icons";
import { absolute } from "@/lib/site";
import styles from "./admin.module.css";
import { Dialog } from "./dialog";
import { tall } from "./fields";
import { SiteState } from "./publishing";

/** A ready-made text and link, and a check that there's a page behind the link yet. */
export function ShareDialog({ path, title, summary, tags, onClose }: { path: string; title: string; summary: string; tags: string[]; onClose: () => void }) {
  const link = absolute(path);
  const marks = tags.slice(0, 3).map((tag) => `#${tag.replace(/[^\p{L}\p{N}]+/gu, "")}`).join(" ");
  const [text, setText] = useState([title, summary, link, marks].filter(Boolean).join("\n\n"));
  const [copied, setCopied] = useState("");
  const [built, setBuilt] = useState<boolean | null>(null);

  const copy = (what: string, value: string) => void navigator.clipboard.writeText(value).then(() => setCopied(what));
  const button = (what: string, value: string, label: string) => (
    <button type="button" className="button small quiet" onClick={() => copy(what, value)}>
      {copied === what ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
      {copied === what ? "Copied" : label}
    </button>
  );

  return (
    <Dialog title="Share it" onClose={onClose} size="wide">
      <SiteState path={path} onKnown={setBuilt} />
      <div className={styles.field}>
        <div className={styles.label}>
          <label htmlFor="share-text">Something to start from</label>
        </div>
        <textarea id="share-text" {...tall(6)} value={text} onChange={(event) => setText(event.target.value)} />
        <p className={styles.help}>Say in your own words why it&apos;s worth reading. That gets read far more often than a bare link.</p>
      </div>
      <div className={styles.buttons}>
        {button("text", text, "Copy the text")}
        {button("link", link, "Copy only the link")}
      </div>
      <div className={styles.buttons}>
        <a className="button small" href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}`} target="_blank" rel="noopener" onClick={() => copy("text", text)}>
          Post on LinkedIn
        </a>
        <a className="button small" href={`https://x.com/intent/post?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener">
          Post on X
        </a>
        <a className="button small" href={`https://www.reddit.com/submit?url=${encodeURIComponent(link)}&title=${encodeURIComponent(title)}`} target="_blank" rel="noopener">
          Post on Reddit
        </a>
      </div>
      <p className={styles.help}>LinkedIn only takes the link, so your text is copied for you to paste.{built === false && " Wait for the rebuild first, or the preview will be empty."}</p>
    </Dialog>
  );
}
