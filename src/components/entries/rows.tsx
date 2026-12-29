"use client";

import Link from "next/link";
import { useContent } from "@/components/content-provider";
import { ArrowRight } from "@/components/icons";
import { Pattern } from "@/components/pattern/pattern";
import type { Post, PostKind } from "@/lib/content/schema";
import { shortDate } from "@/lib/dates";
import styles from "./rows.module.css";

export const KIND: Record<PostKind, { one: string; many: string }> = {
  article: { one: "Article", many: "Articles" },
  note: { one: "Quick note", many: "Quick notes" },
  cheatsheet: { one: "Cheat sheet", many: "Cheat sheets" },
};

/** Posts, one under the other. */
export function Rows({ posts, alike, level: Heading = "h3" }: { posts: Post[]; /** All from the same area, on a page that says so. */ alike?: boolean; level?: "h2" | "h3" }) {
  const areas = useContent().settings.areas.list;
  return (
    <ul className={styles.rows}>
      {posts.map((post) => (
        <li key={post.id}>
          <Link href={`/blog/${post.slug}/`} className={`flips ${styles.row}`}>
            <Pattern name={post.slug} area={post.area} rows={5} columns={7} className={styles.picture} />
            <span className={styles.meta}>
              <b>{alike ? KIND[post.kind].one : areas.find((area) => area.id === post.area)?.name}</b>
              {!alike && `${KIND[post.kind].one}, `}
              {post.published_at && <time dateTime={post.published_at}>{shortDate(post.published_at)}</time>}
            </span>
            <div className={styles.what}>
              <Heading>{post.title}</Heading>
              <p>{post.summary}</p>
            </div>
            <ArrowRight size={22} aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
