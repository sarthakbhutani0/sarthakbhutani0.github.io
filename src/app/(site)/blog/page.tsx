import type { Metadata } from "next";
import { Suspense } from "react";
import { BlogIndex, FilteredBlog } from "@/components/entries/blog-index";
import { content } from "@/lib/content/build";
import { pageMetadata } from "@/lib/content/entries";

const { profile } = content.settings;

export const metadata: Metadata = pageMetadata({
  title: "Blog",
  description: `Notes on Kubernetes, GPU clusters, Linux, networks and being on call, by ${profile.name}.`,
  path: "/blog/",
  image: "blog",
});

export default function Blog() {
  return (
    // The filters come from the address, which only the browser knows. The built page has the full list.
    <Suspense fallback={<BlogIndex topic={null} kind={null} />}>
      <FilteredBlog />
    </Suspense>
  );
}
