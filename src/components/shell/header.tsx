"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { namesOf, useCluster } from "@/components/cluster/provider";
import { useContent } from "@/components/content-provider";
import { Menu, X } from "@/components/icons";
import { SearchButton } from "@/components/search/search";
import { navigation } from "./navigation";
import styles from "./shell.module.css";
import { ThemeButton } from "./theme-button";

export function Header() {
  const content = useContent();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const contact = content.settings.home.sections.some((section) => section.id === "contact" && section.visible);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const close = () => setOpen(false);
  return (
    <header className={styles.header} data-open={open || undefined}>
      <div className={`wrap ${styles.bar}`}>
        <Link href="/" className={styles.name} onClick={close}>
          {content.settings.profile.name}
        </Link>
        <Status />
        <nav id="site-menu" className={styles.nav} aria-label="Main">
          <ul>
            {navigation(content).map((item) => (
              <li key={item.href}>
                <Link href={item.href} aria-current={!item.href.includes("#") && pathname.startsWith(item.href) ? "page" : undefined} onClick={close}>
                  {item.label}
                </Link>
              </li>
            ))}
            {contact && (
              <li className={styles.hello}>
                <Link href="/#contact" onClick={close}>
                  Contact
                </Link>
              </li>
            )}
          </ul>
        </nav>
        <div className={styles.tools}>
          <SearchButton />
          <ThemeButton />
          <button ref={toggle} type="button" className={styles.toggle} aria-expanded={open} aria-controls="site-menu" onClick={() => setOpen(!open)}>
            {open ? <X size={23} aria-hidden="true" /> : <Menu size={23} aria-hidden="true" />}
            <span className="visually-hidden">{open ? "Close the menu" : "Menu"}</span>
          </button>
        </div>
      </div>
      {pathname !== "/" && <LeftUnplugged />}
    </header>
  );
}

/** A small light that says how the cluster is doing, wherever you are on the site. */
function Status() {
  const { boxes, unplugged, health } = useCluster();
  const up = boxes.length - unplugged.size;
  return (
    <Link href="/" className={styles.status} data-health={health}>
      <i aria-hidden="true" />
      {up === boxes.length ? `All ${up} running` : up === 0 ? "Everything is off" : `${up} of ${boxes.length} running`}
    </Link>
  );
}

/** Reading the blog with the lights off is allowed, but the site mentions it. */
function LeftUnplugged() {
  const { boxes, unplugged, health, plugIn } = useCluster();
  if (health === "ok") return null;
  return (
    <div className={styles.left} data-health={health}>
      <p className="wrap">
        <i aria-hidden="true" />
        <span>{health === "down" ? "You left everything unplugged." : `You left ${namesOf(boxes, unplugged)} unplugged.`}</span>
        <button type="button" onClick={plugIn}>
          {unplugged.size > 1 ? "Plug them back in" : "Plug it back in"}
        </button>
      </p>
    </div>
  );
}
