"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { LiveCluster } from "@/components/cluster/live";
import { GUESTS } from "@/components/cluster/model";
import { namesOf, useCluster } from "@/components/cluster/provider";
import { shapeOfRack } from "@/components/cluster/sizes";
import cluster from "@/components/cluster/cluster.module.css";
import { Still, StillAhead } from "@/components/cluster/still";
import { BoxSwitch } from "@/components/cluster/switch";
import { useContent } from "@/components/content-provider";
import { ArrowDown, ArrowRight, Plug, Plus } from "@/components/icons";
import { RichLine } from "@/components/rich-line";
import { SmartLink } from "@/components/smart-link";
import { PHONE, useMedia } from "@/components/use-media";
import { hasDatabase } from "@/lib/api";
import { AREA_COLOURS } from "@/lib/areas";
import type { Experience } from "@/lib/content/schema";
import { duration, period, years } from "@/lib/dates";
import { jobAnchor } from "@/lib/slug";
import { standing } from "./certificates";
import styles from "./stage.module.css";
import { Uptime } from "./uptime";

const ALL = "*";

/**
 * The opening and the work history share one stage. The canvas stays where it is while the
 * text scrolls over it, and the camera flies to whichever job is being read. A phone has no
 * room for both, so there the canvas stays with the opening and every job has its picture.
 */
export function Stage({ work }: { work: { title: string; intro: string } | null }) {
  const content = useContent();
  const { experience } = content;
  const [reading, setReading] = useState(ALL);
  const subject = useMedia(PHONE) ? ALL : reading;
  const [live, setLive] = useState(false);
  const job = live && experience.find(({ id }) => id === subject);
  const cheer = useRef<((pod: string) => void) | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);

  const slot = useCallback(() => {
    const name = subject === ALL ? "all" : "one";
    const shown = [...root.current!.querySelectorAll<HTMLElement>(`[data-slot="${name}"]`)].find((el) => el.offsetParent !== null);
    return (shown ?? root.current!).getBoundingClientRect();
  }, [subject]);

  useEffect(() => {
    const middle = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setReading((entry.target as HTMLElement).dataset.subject!);
      },
      { rootMargin: "-48% 0px -48% 0px" },
    );
    for (const part of root.current!.querySelectorAll("[data-subject]")) middle.observe(part);
    return () => middle.disconnect();
  }, [experience]);

  return (
    <div className={styles.stage} ref={root} data-live={live || undefined}>
      <div className={styles.track} aria-hidden="true">
        <div className={styles.view}>
          <div className={`${cluster.backdrop} ${styles.backdrop}`} ref={backdrop} style={job ? ({ "--job": AREA_COLOURS[job.area] } as CSSProperties) : undefined} />
          <LiveCluster slot={slot} backdrop={backdrop} subject={subject} onLive={setLive} cheerRef={cheer} />
          <div className={styles.slot} data-slot="all" />
          <div className={styles.slotOne} data-slot="one" />
        </div>
      </div>
      <Hero work={Boolean(work && experience.length > 0)} />
      {work && experience.length > 0 && (
        <section id="work" className={styles.work} aria-label={work.title}>
          {experience.map((role, i) => (
            <Job key={role.id} role={role} cheer={(pod) => cheer.current?.(pod)} heading={i === 0 ? work : null} />
          ))}
        </section>
      )}
    </div>
  );
}

function Hero({ work }: { work: boolean }) {
  const { settings } = useContent();
  const { boxes, pods, unplugged, health, waiting, plugIn } = useCluster();
  const { home, profile } = settings;
  const [title, text] = {
    ok: [home.title, home.intro],
    warn: waiting ? [home.crowded_title, home.crowded] : [home.unplugged_title, home.unplugged],
    down: [home.down_title, home.down],
  }[health] as [string, string];
  const words = text.replaceAll("{names}", namesOf(boxes, unplugged)).replaceAll("{count}", waiting === 1 ? "1 module" : `${waiting} modules`);

  return (
    <section className={styles.hero} data-subject={ALL} aria-label="Introduction">
      <div className={`wrap ${styles.front}`}>
        <div className={styles.first}>
          <div className={styles.words}>
            <p className={styles.role}>
              <b>{profile.name}</b>
              {profile.headline}
            </p>
            <h1>{title}</h1>
            <p className={styles.intro}>{words}</p>
            <p className="visually-hidden" role="status">
              {health !== "ok" && `${title} ${words}`}
            </p>
            <div className={styles.actions}>
              {health !== "ok" ? (
                <button type="button" className="button" onClick={plugIn}>
                  <Plug size={18} aria-hidden="true" />
                  Plug everything back in
                </button>
              ) : (
                work && (
                  <a href="#work" className="button">
                    See my work
                    <ArrowDown size={18} aria-hidden="true" />
                  </a>
                )
              )}
              <Link href="/resume/" className="button quiet">
                Résumé
              </Link>
            </div>
          </div>
          <div className={`${styles.slot} ${styles.poster}`} data-slot="all" aria-hidden="true" style={{ "--shape": shapeOfRack({ boxes, pods }) } as CSSProperties}>
            <StillAhead />
            <Still name="all" className={styles.picture} />
          </div>
          <div className={styles.controls}>
            <p className={styles.hint}>Every server is a job, every module something I learned there.</p>
            <div className={styles.switches} role="group" aria-label="Servers you can unplug">
              {boxes.map((box) => (
                <BoxSwitch key={box.id} box={box.id}>
                  {box.label}
                </BoxSwitch>
              ))}
              {hasDatabase && settings.site.guests_open && boxes.some((box) => box.id === GUESTS) && (
                <Link href="/guests/" className={styles.join}>
                  <Plus size={16} aria-hidden="true" />
                  Add yourself
                </Link>
              )}
            </div>
          </div>
        </div>
        <Facts />
      </div>
    </section>
  );
}

/** What somebody with ten seconds wants to know. All of it comes from the lists further down. */
function Facts() {
  const { settings, certifications, as_of } = useContent();
  const certified = certifications.filter((cert) => standing(cert, as_of) === "current");
  return (
    <div className={styles.facts}>
      <Uptime />
      <dl>
        {certified.length > 0 && (
          <div>
            <dt>Certified</dt>
            <dd>
              <a href="#certifications">{certified.map((cert) => cert.short_name).join(", ")}</a>
            </dd>
          </div>
        )}
        {settings.profile.links.length > 0 && (
          <div>
            <dt>Elsewhere</dt>
            <dd>
              {settings.profile.links.map((link) => (
                <SmartLink key={link.url} href={link.url}>
                  {link.label}
                </SmartLink>
              ))}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}

function Job({ role, cheer, heading }: { role: Experience; cheer: (pod: string) => void; heading: { title: string; intro: string } | null }) {
  const { projects, as_of } = useContent();
  const { boxes, pods } = useCluster();
  const box = boxes.find((item) => item.id === role.id);
  const residents = pods.filter((pod) => pod.home === role.id);
  const own = projects.filter((project) => project.experience_id === role.id);

  return (
    <article id={jobAnchor(role.label)} className={styles.job} data-subject={role.id}>
      <div className="wrap">
        <div className={styles.text}>
          {heading && (
            <header className={styles.title}>
              <h2 className="heading">{heading.title}</h2>
              {heading.intro && <p className="lead">{heading.intro}</p>}
            </header>
          )}
          <h3>{role.company}</h3>
          <p className={styles.when}>
            <b>{role.title}</b>
            <span>
              {role.kind === "freelance" ? years(role.started_on, role.ended_on) : `${period(role.started_on, role.ended_on)}, ${duration(role.started_on, role.ended_on ?? as_of)}`}
            </span>
          </p>
          <Still name={`job-${role.id}`} className={styles.portrait} />
          {role.story && (
            <p className={styles.story}>
              <RichLine>{role.story}</RichLine>
            </p>
          )}
          {role.points.length > 0 && (
            <ul className={styles.points}>
              {role.points.map((point) => (
                <li key={point}>
                  <RichLine>{point}</RichLine>
                </li>
              ))}
            </ul>
          )}
          {own.length > 0 && (
            <ul className={styles.projects}>
              {own.map((project) => (
                <li key={project.id}>
                  <Link href={`/projects/${project.slug}/`} className="flips">
                    <h4>{project.title}</h4>
                    <p>{project.summary}</p>
                    <ArrowRight size={20} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {residents.length > 0 && (
            <ul className={styles.residents} aria-label={`What runs on the ${role.label} server`}>
              {residents.map((pod) => (
                <li key={pod.id}>
                  <button type="button" onClick={() => cheer(pod.id)} title={pod.says || undefined}>
                    {pod.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {box && <BoxSwitch box={box.id}>{`${box.label} is plugged in`}</BoxSwitch>}
        </div>
      </div>
    </article>
  );
}
