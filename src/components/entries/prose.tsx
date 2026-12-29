"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, type MouseEvent } from "react";
import { BASE_PATH } from "@/lib/site";

/** Finished text, plus two comforts that need JavaScript: copying code, and links that don't reload the site. */
export function Prose({ html, className }: { html: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    for (const pre of box.current!.querySelectorAll("pre")) {
      if (pre.parentElement!.classList.contains("code")) continue;
      const frame = document.createElement("div");
      frame.className = "code";
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Copy";
      pre.replaceWith(frame);
      frame.append(pre, button);
    }
  }, [html]);

  const click = async (event: MouseEvent) => {
    const target = event.target as HTMLElement;
    const copy = target.closest<HTMLButtonElement>(".code > button");
    if (copy) {
      const code = copy.parentElement!.querySelector("pre")!.innerText.trimEnd();
      copy.textContent = await navigator.clipboard.writeText(code).then(() => "Copied", () => "Select it instead");
      setTimeout(() => (copy.textContent = "Copy"), 1600);
      return;
    }
    const link = target.closest("a");
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    // Pages here end in a slash. Anything else is a file, and files are the browser's business.
    if (link.origin !== location.origin || link.target || !link.pathname.endsWith("/") || (link.pathname === location.pathname && link.hash)) return;
    event.preventDefault();
    router.push(link.pathname.slice(BASE_PATH.length) + link.search + link.hash);
  };

  return <div ref={box} className={`prose ${className ?? ""}`} onClick={click} dangerouslySetInnerHTML={{ __html: html }} />;
}
