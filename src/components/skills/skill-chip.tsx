"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useContent } from "@/components/content-provider";
import { X } from "@/components/icons";
import { AREA_COLOURS, type Area } from "@/lib/areas";
import type { Skill } from "@/lib/content/schema";
import { slugify } from "@/lib/slug";
import { levelSays, Mark } from "./level";
import styles from "./skills.module.css";

/** A skill, and what it says about itself when pressed. An anchor gives it an address, and following that makes it speak. */
export function SkillChip({ skill, area, hidden, anchor }: { skill: Skill; area: Area; hidden?: boolean; anchor?: boolean }) {
  const [open, setOpen] = useState(false);
  const item = useRef<HTMLLIElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = anchor ? slugify(skill.name) : undefined;

  useEffect(() => {
    if (!id) return;
    const check = () => {
      if (location.hash.slice(1) === id) setOpen(true);
    };
    const frame = requestAnimationFrame(check);
    window.addEventListener("hashchange", check);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", check);
    };
  }, [id]);

  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => {
      if (!item.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("focusin", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <li ref={item} id={id} hidden={hidden}>
      <button ref={button} type="button" className={styles.chip} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Mark level={skill.level} />
        {skill.name}
      </button>
      {open && !hidden && <Speech skill={skill} area={area} close={() => setOpen(false)} />}
    </li>
  );
}

function Speech({ skill, area, close }: { skill: Skill; area: Area; close: () => void }) {
  const { experience, posts, settings } = useContent();
  const box = useRef<HTMLDivElement>(null);
  const job = experience.find((role) => role.id === skill.box);
  const named = skill.name.toLowerCase();
  const reading = posts.filter((post) => post.tags.some((tag) => tag.toLowerCase() === named) || ` ${post.title.toLowerCase()} `.includes(` ${named} `)).slice(0, 2);
  const work = settings.home.sections.some((section) => section.id === "work" && section.visible);

  // A popover sits on top of the page, so no column or panel can cut it off. This puts it over
  // its chip, or under it when there's no room, and never past the edge of the screen.
  useLayoutEffect(() => {
    const bubble = box.current!;
    bubble.showPopover();
    const place = () => {
      const chip = bubble.parentElement!.getBoundingClientRect();
      const [edge, gap] = [14, 11];
      const middle = chip.left + chip.width / 2;
      const left = Math.max(edge, Math.min(middle - bubble.offsetWidth / 2, document.documentElement.clientWidth - bubble.offsetWidth - edge));
      const below = chip.top - bubble.offsetHeight - gap < 80;
      bubble.toggleAttribute("data-below", below);
      bubble.style.setProperty("--x", `${left + scrollX}px`);
      bubble.style.setProperty("--y", `${(below ? chip.bottom + gap : chip.top - bubble.offsetHeight - gap) + scrollY}px`);
      bubble.style.setProperty("--tip", `${middle - left}px`);
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, []);

  return (
    <div ref={box} popover="manual" className={styles.speech} style={{ "--tint": AREA_COLOURS[area] } as CSSProperties}>
      <div>
        <p className={styles.name}>{skill.name}</p>
        {skill.note && <p>{skill.note}</p>}
        <p className={styles.where}>
          {job && work ? <Link href="/#work">{levelSays(skill.level, job)}</Link> : levelSays(skill.level, job)}
        </p>
        {reading.map((post) => (
          <p key={post.id}>
            <Link href={`/blog/${post.slug}/`}>{post.title}</Link>
          </p>
        ))}
      </div>
      <button type="button" className={styles.close} onClick={close} aria-label="Close">
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
