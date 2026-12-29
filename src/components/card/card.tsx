"use client";

import { useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { useContent } from "@/components/content-provider";
import { KIND } from "@/components/entries/rows";
import { readPager } from "@/components/labs/pager";
import { Pattern } from "@/components/pattern/pattern";
import { AREA_COLOURS, AREAS, type Area } from "@/lib/areas";
import type { SiteContent } from "@/lib/content/schema";
import { LABS } from "@/lib/labs";
import { local, SITE_URL } from "@/lib/site";
import styles from "./card.module.css";

const readHash = () => decodeURIComponent(location.hash.slice(1));
const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

interface Look {
  title: string;
  kind?: string;
  /** Its colour. */
  area?: Area;
  /** Without one it gets the same pattern as the page. */
  picture?: ReactNode;
}

const Cluster = () => (
  // A plain image: it's photographed once and never downloaded by a visitor.
  <img src={local("/stills/all-day.webp")} alt="" className={styles.cluster} />
);

const Pager = ({ message }: { message: string }) => {
  const { time, text } = readPager(message);
  return (
    <div className={styles.pager}>
      <i />
      <p>
        <b>{time}</b>
        {text}
      </p>
    </div>
  );
};

/** What the preview of each page shows. The names are the ones used in the pages' metadata. */
function lookOf(name: string, content: SiteContent): Look {
  const { home, areas } = content.settings;
  const section = (id: string) => home.sections.find((item) => item.id === id)?.title;
  const [kind, ...rest] = name.split("-");
  const slug = rest.join("-");

  if (kind === "posts") {
    const post = content.posts.find((item) => item.slug === slug)!;
    return { title: post.title, kind: KIND[post.kind].one, area: post.area };
  }
  if (kind === "projects") {
    const project = content.projects.find((item) => item.slug === slug)!;
    return { title: project.title, kind: "Project", area: project.area };
  }
  if (kind === "drills") {
    const drill = content.drills.find((item) => item.slug === slug)!;
    return { title: drill.title, kind: "Can you fix it?", area: drill.area, picture: <Pager message={drill.pager} /> };
  }
  if (kind === "skills") {
    const area = AREAS.find((id) => id === slug)!;
    return { title: areas.list.find(({ id }) => id === area)!.name, kind: "Skills", area };
  }
  if (kind === "pages") return { title: content.pages.find((item) => item.slug === slug)!.title };
  const fixed: Record<string, Look> = {
    home: { title: home.title, picture: <Cluster /> },
    blog: { title: section("writing") ?? "Blog" },
    resume: { title: "Résumé" },
    ask: { title: section("questions") ?? "Questions", area: "ai" },
    guests: { title: "Deploy yourself", area: "low-latency" },
    library: { title: "Library", area: "observability" },
    labs: { title: section("labs") ?? "Labs", area: "security" },
    "labs-on-call": { title: "On call", kind: "Lab", area: "observability", picture: content.drills[0] && <Pager message={content.drills[0].pager} /> },
    ...Object.fromEntries(LABS.map(({ slug, title, area }) => [`labs-${slug}`, { title, kind: "Lab", area }])),
  };
  return fixed[name] ?? { title: home.title, picture: <Cluster /> };
}

/** Every page's share image, by name. scripts/finish.ts goes through the list. */
export const cardNames = (content: SiteContent): string[] => [
  "home", "blog", "resume", "ask", "guests", "library", "labs", "labs-on-call",
  ...LABS.map((lab) => `labs-${lab.slug}`),
  ...AREAS.map((area) => `skills-${area}`),
  ...content.posts.map((post) => `posts-${post.slug}`),
  ...content.projects.map((project) => `projects-${project.slug}`),
  ...content.pages.map((page) => `pages-${page.slug}`),
  ...content.drills.map((drill) => `drills-${drill.slug}`),
];

/** A 1200 by 630 preview of the page named after the #, such as "home" or "posts-my-slug". */
export function Card() {
  const content = useContent();
  const name = useSyncExternalStore(subscribe, readHash, () => "home") || "home";
  const { profile } = content.settings;
  const { title, kind, area = "infrastructure", picture } = lookOf(name, content);
  // The same name as on the page itself, so the picture in a message is the one people find there.
  const pattern = name.replace(/^(posts|projects|skills)-/, "");
  const address = SITE_URL.replace(/^https?:\/\//, "");

  return (
    <div className={styles.card} style={{ "--tint": AREA_COLOURS[area] } as CSSProperties} data-name={name} data-names={JSON.stringify(cardNames(content))}>
      <div className={styles.art}>{picture ?? <Pattern name={pattern} area={area} rows={8} columns={10} />}</div>
      {kind && <p className={styles.kind}>{kind}</p>}
      <h1 data-size={title.length > 48 ? "s" : title.length > 20 ? "m" : "l"}>{title}</h1>
      <p className={styles.by}>
        <b>{profile.name}</b>
        <span>{address.startsWith("localhost") ? profile.headline : address}</span>
      </p>
    </div>
  );
}
