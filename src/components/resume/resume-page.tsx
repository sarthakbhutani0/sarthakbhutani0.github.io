"use client";

import { useContent } from "@/components/content-provider";
import { standing } from "@/components/home/certificates";
import { Download, Printer } from "@/components/icons";
import { RichLine } from "@/components/rich-line";
import { shortMonthYear, years } from "@/lib/dates";
import { local, SITE_URL } from "@/lib/site";
import styles from "./resume.module.css";

/** Works as a page and as the source of the PDF, which the pipeline prints from it. */
export function ResumePage() {
  const { settings, experience, projects, certifications, skill_groups, education, as_of } = useContent();
  const { profile, resume } = settings;
  const current = certifications.filter((cert) => standing(cert, as_of) === "current");
  const studying = certifications.filter((cert) => standing(cert, as_of) === "studying");
  // A résumé is about what's done. The site shows what's still being learnt.
  const skills = skill_groups
    .map((group) => ({ ...group, skills: group.skills.filter((skill) => skill.level !== "learning") }))
    .filter((group) => group.skills.length > 0);
  // The jobs already tell about theirs. Saying everything twice makes a third page.
  const own = projects.filter((project) => project.experience_id === null);
  const site = SITE_URL.replace(/^https?:\/\//, "");

  return (
    <div className={styles.desk}>
      <div className={`wrap ${styles.actions}`}>
        <a
          className="button"
          href={resume.file_url || local("/resume.pdf")}
          download={`${profile.name.replaceAll(" ", "-")}-Resume.pdf`}
        >
          <Download size={17} aria-hidden="true" />
          Download PDF
        </a>
        <button type="button" className="button quiet" onClick={() => window.print()}>
          <Printer size={17} aria-hidden="true" />
          Print
        </button>
      </div>

      <article className={styles.paper}>
        <header>
          <h1>{profile.name}</h1>
          <p className={styles.headline}>{profile.headline}</p>
          <ul className={styles.contact}>
            {profile.location && <li>{profile.location}</li>}
            {profile.email && (
              <li>
                <a href={`mailto:${profile.email}`}>{profile.email}</a>
              </li>
            )}
            {!site.startsWith("localhost") && (
              <li>
                <a href={`${SITE_URL}/`}>{site}</a>
              </li>
            )}
            {profile.links.map((link) => (
              <li key={link.url}>
                <a href={link.url}>{link.url.replace(/^https?:\/\/(www\.)?|\/$/g, "")}</a>
              </li>
            ))}
          </ul>
        </header>

        <p className={styles.summary}>{resume.summary}</p>

        <section>
          <h2>Experience</h2>
          {experience.map((role) => (
            <div key={role.id} className={styles.item}>
              <div className={styles.line}>
                <h3>{role.title}</h3>
                <p>{role.kind === "freelance" ? years(role.started_on, role.ended_on) : `${shortMonthYear(role.started_on)} to ${role.ended_on ? shortMonthYear(role.ended_on) : "now"}`}</p>
              </div>
              <p className={styles.where}>
                {role.company}
                {role.location && `, ${role.location}`}
              </p>
              <ul>
                {role.points.map((point) => (
                  <li key={point}>
                    <RichLine>{point}</RichLine>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        {current.length > 0 && (
          <section>
            <h2>Certifications</h2>
            <ul className={styles.plain}>
              {current.map((cert) => (
                <li key={cert.id} className={styles.line}>
                  <span>
                    <strong>{cert.name}</strong>, {cert.issuer}
                  </span>
                  <span>{shortMonthYear(cert.issued_on!)}</span>
                </li>
              ))}
            </ul>
            {studying.length > 0 && <p className={styles.studying}>Studying for: {studying.map((cert) => cert.name).join("; ")}.</p>}
          </section>
        )}

        <section>
          <h2>Skills</h2>
          <dl className={styles.skills}>
            {skills.map((group) => (
              <div key={group.id}>
                <dt>{group.name}</dt>
                <dd>{group.skills.map((skill) => skill.name).join(", ")}</dd>
              </div>
            ))}
          </dl>
        </section>

        {resume.show_projects && own.length > 0 && (
          <section>
            <h2>Projects</h2>
            <ul className={styles.projects}>
              {own.map((project) => (
                <li key={project.id}>
                  <strong>{project.title}.</strong> {project.summary}{project.result && ` ${project.result}.`}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h2>Education</h2>
          <ul className={styles.plain}>
            {education.map((item) => (
              <li key={item.id} className={styles.line}>
                <span>
                  <strong>{item.degree}</strong>, {item.school}
                  {item.location && `, ${item.location}`}
                </span>
                <span>{item.finished}</span>
              </li>
            ))}
          </ul>
        </section>
      </article>
    </div>
  );
}
