"use client";

import { useState, useSyncExternalStore } from "react";
import { useContent } from "@/components/content-provider";
import { Check, Link as LinkIcon, ThumbsUp } from "@/components/icons";
import { hasDatabase, sayThanks } from "@/lib/api";
import type { Post } from "@/lib/content/schema";
import styles from "./entries.module.css";

const KEY = "thanked";
const read = () => {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
};
const subscribe = (onChange: () => void) => {
  window.addEventListener(KEY, onChange);
  return () => window.removeEventListener(KEY, onChange);
};

/** One button for "this helped", one to pass the post on. */
export function Thanks({ post }: { post: Post }) {
  const { thanks } = useContent();
  const [total, setTotal] = useState<number | null>(null);
  const said = useSyncExternalStore(subscribe, read, () => "").split(" ").includes(post.id);
  const count = total ?? thanks[post.id] ?? 0;

  const press = async () => {
    try {
      localStorage.setItem(KEY, `${read()} ${post.id}`.trim());
    } catch {
      // Without storage the button can be pressed again. The database counts one a day anyway.
    }
    window.dispatchEvent(new Event(KEY));
    setTotal(count + 1);
    await sayThanks(post.slug).then(setTotal, () => {});
  };

  return (
    <div className={styles.thanks}>
      {hasDatabase && (
        <button type="button" className="button" onClick={press} disabled={said}>
          {said ? <Check size={20} aria-hidden="true" /> : <ThumbsUp size={20} aria-hidden="true" />}
          {said ? "Glad it did" : "This helped"}
          {count > 0 && <span className={styles.tally}>{count}</span>}
        </button>
      )}
      <Share title={post.title} />
    </div>
  );
}

/** The phone's own share sheet, or the address on the clipboard. */
function Share({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = location.origin + location.pathname;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) return navigator.share({ title, url }).catch(() => {});
    await navigator.clipboard.writeText(url).then(() => setCopied(true), () => {});
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <button type="button" className="button quiet" onClick={share}>
      {copied ? <Check size={20} aria-hidden="true" /> : <LinkIcon size={20} aria-hidden="true" />}
      <span role="status">{copied ? "Link copied" : "Share"}</span>
    </button>
  );
}
