"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useContent } from "@/components/content-provider";
import { Rss } from "@/components/icons";
import { POST_KINDS } from "@/lib/content/kinds";
import type { PostKind } from "@/lib/content/schema";
import { local } from "@/lib/site";
import styles from "./blog.module.css";
import { Opening } from "./opening";
import { KIND, Rows } from "./rows";

export function FilteredBlog() {
  const query = useSearchParams();
  return <BlogIndex topic={query.get("topic")} kind={query.get("kind")} />;
}

const address = (kind: string | null, topic: string | null) => {
  const query = new URLSearchParams([...(kind ? [["kind", kind]] : []), ...(topic ? [["topic", topic]] : [])]);
  return query.size ? `/blog/?${query}` : "/blog/";
};

export function BlogIndex({ topic, kind }: { topic: string | null; kind: string | null }) {
  const { posts, settings } = useContent();
  const intro = settings.home.sections.find((section) => section.id === "writing")?.intro;
  const kinds = POST_KINDS.filter((name) => posts.some((post) => post.kind === name));
  const shownKind = kinds.includes(kind as PostKind) ? (kind as PostKind) : null;
  const ofKind = posts.filter((post) => !shownKind || post.kind === shownKind);
  const tagged = (tag: string) => ofKind.filter((post) => post.tags.includes(tag)).length;
  const shownTopic = topic && tagged(topic) ? topic : null;
  // Only topics that several posts share are worth a button. Tags on posts can lead here for any of them.
  const topics = [...new Set(ofKind.flatMap((post) => post.tags))]
    .filter((tag) => tagged(tag) > 1 || tag === shownTopic)
    .sort((a, b) => tagged(b) - tagged(a) || a.localeCompare(b));
  const shown = ofKind.filter((post) => !shownTopic || post.tags.includes(shownTopic));

  return (
    <>
      <Opening title="Blog" summary={intro}>
        {posts.length > 0 && (
          <a href={local("/feed.xml")} className={styles.feed}>
            <Rss size={16} aria-hidden="true" />
            RSS feed
          </a>
        )}
      </Opening>
      <div className={`wrap ${styles.blog}`}>
        {(kinds.length > 1 || topics.length > 0) && (
          <div className={styles.filters}>
            {kinds.length > 1 && (
              <nav aria-label="Kind" className={styles.kinds}>
                <Link href={address(null, shownTopic)} scroll={false} aria-current={shownKind ? undefined : "true"}>
                  Everything
                </Link>
                {kinds.map((name) => (
                  <Link key={name} href={address(name, null)} scroll={false} aria-current={shownKind === name ? "true" : undefined}>
                    {KIND[name].many}
                  </Link>
                ))}
              </nav>
            )}
            {topics.length > 0 && (
              <nav aria-label="Topics" className={styles.topics}>
                {topics.map((name) => (
                  <Link key={name} href={address(shownKind, shownTopic === name ? null : name)} scroll={false} aria-current={shownTopic === name ? "true" : undefined}>
                    {name}
                  </Link>
                ))}
              </nav>
            )}
          </div>
        )}
        {shown.length > 0 ? <Rows posts={shown} level="h2" /> : <p>No posts yet.</p>}
      </div>
    </>
  );
}
