"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { useContent } from "@/components/content-provider";
import { Opening } from "@/components/entries/opening";
import { Prose } from "@/components/entries/prose";
import { Rows } from "@/components/entries/rows";
import { standing } from "@/components/home/certificates";
import { ArrowRight } from "@/components/icons";
import { Shelf } from "@/components/labs/shelf";
import { Reading } from "@/components/library/reading";
import { AREA_COLOURS, type Area } from "@/lib/areas";
import styles from "./area-hub.module.css";
import { SkillChip } from "./skill-chip";
import chips from "./skills.module.css";

/** Everything the site has about one kind of work, on one page. */
export function AreaHub({ area, html }: { area: Area; html: string }) {
  const { settings, skill_groups, certifications, projects, posts, drills, resources, as_of } = useContent();
  const info = settings.areas.list.find(({ id }) => id === area)!;
  const mine = <T extends { area: Area }>(rows: T[]) => rows.filter((row) => row.area === area);
  const groups = mine(skill_groups);
  const certs = mine(certifications).filter((cert) => standing(cert, as_of) !== "expired");
  const [work, writing, broken, shelf] = [mine(projects), mine(posts), mine(drills), mine(resources)];

  return (
    <>
      <Opening title={info.name} summary={info.intro} art={{ name: area, area }} />
      <div className={`wrap ${styles.hub}`}>
        {html && (
          <Section title="How I work">
            <Prose html={html} />
          </Section>
        )}
        {certs.length > 0 && (
          <Section title="Certifications">
            <ul className={styles.certs}>
              {certs.map((cert) => (
                <li key={cert.id}>
                  <Link href="/#certifications">{cert.name}</Link>
                  {standing(cert, as_of) === "studying" && <span>Studying for it now</span>}
                </li>
              ))}
            </ul>
          </Section>
        )}
        {groups.length > 0 && (
          <Section title="What I know">
            <div className={`${chips.groups} ${chips.area}`} style={{ "--tint": AREA_COLOURS[area] } as CSSProperties}>
              {groups.map((group) => (
                <div key={group.id}>
                  <h3>{group.name}</h3>
                  <ul className={chips.chips}>
                    {group.skills.map((skill) => (
                      <SkillChip key={skill.name} skill={skill} area={area} anchor />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Section>
        )}
        {work.length > 0 && (
          <Section title="Where I used it" flush>
            <ul>
              {work.map((project) => (
                <li key={project.id}>
                  <Link href={`/projects/${project.slug}/`} className="flips">
                    <h3>{project.title}</h3>
                    <p>{project.summary}</p>
                    <ArrowRight size={22} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}
        {broken.length > 0 && (
          <Section title="Fix one yourself">
            <div className={`night ${styles.pagers}`}>
              <Shelf only={broken} level="h3" />
            </div>
          </Section>
        )}
        {writing.length > 0 && (
          <Section title="Written about it" flush>
            <Rows posts={writing} alike />
          </Section>
        )}
        {shelf.length > 0 && (
          <Section title="Worth your time">
            <Reading resources={shelf} />
          </Section>
        )}
        <nav className="split" aria-label="Other areas">
          <p className={styles.title}>The rest of it</p>
          <ul className={styles.others}>
            {settings.areas.list
              .filter(({ id }) => id !== area)
              .map(({ id, name }) => (
                <li key={id}>
                  <Link href={`/skills/${id}/`} className="button quiet small">
                    {name}
                  </Link>
                </li>
              ))}
          </ul>
        </nav>
      </div>
    </>
  );
}

/** A list of rows is flush: its first line of text sits level with the title. */
const Section = ({ title, flush, children }: { title: string; flush?: boolean; children: ReactNode }) => (
  <section className="split">
    <h2 className={styles.title}>{title}</h2>
    <div className={flush ? styles.flush : undefined}>{children}</div>
  </section>
);
