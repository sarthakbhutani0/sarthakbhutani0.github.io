import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getPageBySlug } from "@/lib/data";
import { Markdown } from "@/components/markdown";
import { Reveal } from "@/components/site/reveal";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPageBySlug(slug);
  if (!page || !page.enabled) return {};
  return { title: page.title, description: page.description || undefined };
}

export default async function CustomPage({ params }: Params) {
  const { slug } = await params;
  const page = await getPageBySlug(slug);
  if (!page || !page.enabled) notFound();

  return (
    <article className="mx-auto max-w-3xl px-4 pb-24 pt-32 sm:px-6 sm:pt-36">
      <Reveal>
        <h1 className="mb-3 text-4xl font-bold tracking-tight sm:text-5xl">{page.title}</h1>
        {page.description && (
          <p className="mb-10 text-lg text-muted-foreground">{page.description}</p>
        )}
        <Markdown
          content={page.content}
          className="text-muted-foreground [&_h2]:text-foreground [&_h3]:text-foreground [&_h4]:text-foreground [&_strong]:text-foreground"
        />
      </Reveal>
    </article>
  );
}
