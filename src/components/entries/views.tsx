"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { AskForm } from "@/components/ask/ask-form";
import { Conversation } from "@/components/ask/answer";
import { useContent } from "@/components/content-provider";
import { ArrowRight } from "@/components/icons";
import { SmartLink } from "@/components/smart-link";
import { hasDatabase } from "@/lib/api";
import { AREA_COLOURS } from "@/lib/areas";
import type { Post } from "@/lib/content/schema";
import { fullDate } from "@/lib/dates";
import { sizeIn } from "@/lib/pictures";
import { local } from "@/lib/site";
import styles from "./entries.module.css";
import type { EntryBody } from "./entry";
import { Opening } from "./opening";
import { Prose } from "./prose";
import { Thanks } from "./thanks";
import { KIND, Rows } from "./rows";

type ViewProps = { slug: string; body: EntryBody | null };

function Body({ body, aside }: { body: EntryBody | null; aside?: ReactNode }) {
  return (
    <div className={`wrap ${styles.columns}`}>
      {body ? <Prose html={body.html} /> : <p className={styles.loading}>Loading the text</p>}
      {aside && <aside className={styles.aside}>{aside}</aside>}
    </div>
  );
}

/** Where to jump to, on anything long enough to get lost in. */
const contents = (body: EntryBody | null) =>
  body && body.headings.length > 2 ? (
    <nav aria-label="On this page">
      <h2>On this page</h2>
      <ol>
        {body.headings.map((heading) => (
          <li key={heading.id}>
            <a href={`#${heading.id}`}>{heading.text}</a>
          </li>
        ))}
      </ol>
    </nav>
  ) : null;

function Cover({ src }: { src: string }) {
  return src ? (
    <div className="wrap">
      <img className={styles.cover} src={local(src)} alt="" {...sizeIn(src)} />
    </div>
  ) : null;
}

/** Same series first, then shared topics, then the same area. Never more than three. */
export function related(post: Post, posts: Post[]): Post[] {
  const score = (other: Post) => (other.area === post.area ? 1 : 0) + 2 * other.tags.filter((tag) => post.tags.includes(tag)).length;
  return posts
    .filter((other) => other.id !== post.id && !(post.series && other.series === post.series))
    .map((other) => ({ other, points: score(other) }))
    .sort((a, b) => b.points - a.points)
    .slice(0, 3)
    .map(({ other }) => other);
}

export function PostView({ slug, body }: ViewProps) {
  const { posts, questions, settings } = useContent();
  const post = posts.find((item) => item.slug === slug)!;
  const series = post.series ? posts.filter((item) => item.series === post.series).reverse() : [];
  const asked = questions.filter((question) => question.post_id === post.id);
  const more = related(post, posts);

  return (
    <article>
      <Opening
        title={post.title}
        summary={post.summary}
        art={{ name: post.slug, area: post.area }}
        above={
          <p className={styles.meta}>
            <Link href="/blog/">{KIND[post.kind].one}</Link>
            {post.published_at && <time dateTime={post.published_at}>{fullDate(post.published_at)}</time>}
            {body && <span>{body.minutes} min read</span>}
          </p>
        }
      />
      <span className={styles.progress} aria-hidden="true" />
      <Cover src={post.cover} />
      <Body body={body} aside={contents(body)} />
      <div className={`wrap ${styles.after}`}>
        <div className={styles.narrow}>
          <Thanks post={post} />
          {post.tags.length > 0 && (
            <ul className="tags" aria-label="Topics">
              {post.tags.map((tag) => (
                <li key={tag}>
                  <Link href={`/blog/?topic=${encodeURIComponent(tag)}`}>{tag}</Link>
                </li>
              ))}
            </ul>
          )}
          {series.length > 1 && (
            <nav className={styles.series} aria-label={`Series: ${post.series}`}>
              <h2>{post.series}</h2>
              <ol>
                {series.map((item) => (
                  <li key={item.id}>{item.id === post.id ? <span aria-current="page">{item.title}</span> : <Link href={`/blog/${item.slug}/`}>{item.title}</Link>}</li>
                ))}
              </ol>
            </nav>
          )}
          {asked.map((question) => (
            <Conversation key={question.id} question={question} built={null} />
          ))}
          {hasDatabase && settings.site.questions_open && (
            <details className={styles.ask}>
              <summary>Something unclear? Ask me</summary>
              <AskForm about={post.slug} title="What's unclear?" />
            </details>
          )}
        </div>
      </div>
      {more.length > 0 && (
        <div className={`wrap ${styles.more}`}>
          <h2 className="heading">More like this</h2>
          <Rows posts={more} />
        </div>
      )}
    </article>
  );
}

export function ProjectView({ slug, body }: ViewProps) {
  const { projects, experience } = useContent();
  const index = projects.findIndex((item) => item.slug === slug);
  const project = projects[index]!;
  const next = projects[(index + 1) % projects.length]!;
  const job = experience.find((role) => role.id === project.experience_id);
  const facts = (
    [
      ["Before", project.before],
      ["After", project.after],
      ["How it went", project.result],
    ] as const
  ).filter(([, value]) => value);

  return (
    <article>
      <Opening
        title={project.title}
        summary={project.summary}
        art={{ name: project.slug, area: project.area }}
        above={
          <p className={styles.meta}>
            <Link href="/#work">Work</Link>
            {job && <span>{job.kind === "freelance" ? "For a client" : `At ${job.label}`}</span>}
            {!project.finished && <span>Still being built</span>}
          </p>
        }
      />
      {facts.length > 0 && (
        <div className={`wrap ${styles.facts}`} style={{ "--tint": AREA_COLOURS[project.area] } as CSSProperties}>
          <dl>
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <Cover src={project.cover} />
      <Body
        body={body}
        aside={
          (project.tags.length > 0 || project.links.length > 0) && (
            <>
              {project.tags.length > 0 && (
                <>
                  <h2>What&apos;s in it</h2>
                  <ul className="tags">
                    {project.tags.map((tag) => (
                      <li key={tag}>{tag}</li>
                    ))}
                  </ul>
                </>
              )}
              {project.links.length > 0 && (
                <>
                  <h2>Links</h2>
                  <ul>
                    {project.links.map((link) => (
                      <li key={link.url}>
                        <SmartLink href={link.url}>{link.label}</SmartLink>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )
        }
      />
      {next.id !== project.id && (
        <div className={`wrap ${styles.more}`}>
          <Link href={`/projects/${next.slug}/`} className={`flips ${styles.next}`}>
            <small>Next project</small>
            <strong>{next.title}</strong>
            <ArrowRight size={28} aria-hidden="true" />
          </Link>
        </div>
      )}
    </article>
  );
}

export function PageView({ slug, body }: ViewProps) {
  const page = useContent().pages.find((item) => item.slug === slug)!;
  return (
    <article className={styles.page}>
      <Opening title={page.title} summary={page.summary} />
      <Body body={body} aside={contents(body)} />
    </article>
  );
}
