import type { Metadata } from "next";
import { Entry } from "@/components/entries/entry";
import { JsonLd } from "@/components/json-ld";
import { content } from "@/lib/content/build";
import { entryBody, entryMetadata, entryParams } from "@/lib/content/entries";
import { postFacts, trailFacts } from "@/lib/content/facts";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export const generateStaticParams = () => entryParams("posts");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return entryMetadata("posts", slug, `/blog/${slug}/`);
}

export default async function Post({ params }: Props) {
  const { slug } = await params;
  const post = content.posts.find((item) => item.slug === slug);
  return (
    <>
      {post && <JsonLd data={[postFacts(post), trailFacts(["Blog", "/blog/"], [post.title, `/blog/${slug}/`])]} />}
      <Entry kind="posts" slug={slug} built={entryBody("posts", slug)} />
    </>
  );
}
