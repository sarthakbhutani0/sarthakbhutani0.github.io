"use client";

import Link from "next/link";
import { useContent } from "@/components/content-provider";
import { Rows } from "@/components/entries/rows";
import { ArrowRight } from "@/components/icons";
import { Part, type PartProps } from "./part";

const SHOWN = 5;

export function Writing(part: PartProps) {
  const { posts } = useContent();
  return (
    <Part
      id="writing"
      tone="paper"
      {...part}
      aside={
        posts.length > SHOWN && (
          <Link href="/blog/" className="button quiet small">
            All {posts.length} posts
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        )
      }
    >
      <Rows posts={posts.slice(0, SHOWN)} />
    </Part>
  );
}
