"use client";

import Link from "next/link";
import { useContent } from "@/components/content-provider";
import { SmartLink } from "@/components/smart-link";
import { hasDatabase } from "@/lib/api";
import { AREA_COLOURS, AREAS } from "@/lib/areas";
import { fullDate } from "@/lib/dates";
import type { Release } from "@/lib/release";
import { local } from "@/lib/site";
import { navigation } from "./navigation";
import styles from "./shell.module.css";

export function Footer({ release }: { release: Release }) {
  const content = useContent();
  const { settings, posts, pages, resources, guests } = content;
  const { profile, site } = settings;

  return (
    <footer className={`night ${styles.footer}`}>
      <div className={`wrap ${styles.footing}`}>
        <div>
          <p className={styles.signoff}>{profile.name}</p>
          <p className={styles.small}>
            {site.footer_note && <>{site.footer_note} </>}
            Last deployed {fullDate(release.built_at)}
            {release.commit && <>, build {release.commit.slice(0, 7)}</>}.
          </p>
        </div>
        <nav aria-label="Footer" className={styles.footerLinks}>
          <ul>
            {navigation(content).map((item) => (
              <li key={item.href}>
                <Link href={item.href}>{item.label}</Link>
              </li>
            ))}
          </ul>
          <ul>
            {(guests.length > 0 || (hasDatabase && site.guests_open)) && (
              <li>
                <Link href="/guests/">Guests</Link>
              </li>
            )}
            {resources.length > 0 && (
              <li>
                <Link href="/library/">Library</Link>
              </li>
            )}
            {pages.filter((page) => !page.in_nav).map((page) => (
              <li key={page.id}>
                <Link href={`/${page.slug}/`}>{page.title}</Link>
              </li>
            ))}
            {posts.length > 0 && (
              <li>
                <a href={local("/feed.xml")}>RSS</a>
              </li>
            )}
            {site.status_url && (
              <li>
                <SmartLink href={site.status_url}>Status</SmartLink>
              </li>
            )}
          </ul>
          <ul>
            {profile.links.map((link) => (
              <li key={link.url}>
                <SmartLink href={link.url}>{link.label}</SmartLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      {/* Six cables, one for each kind of work. */}
      <div className={styles.cables} aria-hidden="true">
        {AREAS.map((area) => (
          <i key={area} style={{ background: AREA_COLOURS[area] }} />
        ))}
      </div>
    </footer>
  );
}
