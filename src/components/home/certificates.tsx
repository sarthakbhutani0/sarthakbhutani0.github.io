"use client";

import { useContent } from "@/components/content-provider";
import { ArrowUpRight } from "@/components/icons";
import { SmartLink } from "@/components/smart-link";
import type { Certification } from "@/lib/content/schema";
import { shortMonthYear } from "@/lib/dates";
import styles from "./certificates.module.css";
import { Part, type PartProps } from "./part";
import { Lid } from "./stickers";

export type Standing = "current" | "expired" | "studying";
export const standing = (cert: Certification, today: string): Standing =>
  !cert.issued_on ? "studying" : cert.expires_on && cert.expires_on < today ? "expired" : "current";

const when = ({ issued_on, expires_on }: Certification, state: Standing) =>
  shortMonthYear(issued_on!) + (expires_on ? `, ${state === "expired" ? "ran out" : "good until"} ${shortMonthYear(expires_on)}` : "");

const LISTS: [Standing, string][] = [
  ["current", "Valid today"],
  ["studying", "Next ones"],
  ["expired", "Older ones, no longer renewed"],
];

export function Certificates(part: PartProps) {
  const { certifications, education, as_of } = useContent();
  const lists = LISTS.map(([state, title]) => ({ state, title, certs: certifications.filter((cert) => standing(cert, as_of) === state) })).filter(({ certs }) => certs.length > 0);

  return (
    <Part id="certifications" tone="paper" {...part}>
      <div className={styles.columns}>
        {/* The stickers are for playing with. Everything they say is in the list. */}
        <div className={styles.lid}>
          <Lid certs={lists.flatMap(({ certs, state }) => certs.map((cert) => ({ id: cert.id, name: cert.short_name, area: cert.area, standing: state })))} />
        </div>
        <div className={styles.lists}>
          {lists.map(({ state, title, certs }) => (
            <section key={state}>
              <h3>{title}</h3>
              <ul className={styles.list}>
                {certs.map((cert) => (
                  <li key={cert.id}>
                    <div>
                      <b>{cert.name}</b>
                      <span>{cert.issuer}</span>
                    </div>
                    {state !== "studying" && <span className={styles.when}>{when(cert, state)}</span>}
                    {cert.verify_url && (
                      <SmartLink href={cert.verify_url} className={styles.verify}>
                        Check it<span className="visually-hidden">, {cert.short_name}</span>
                        <ArrowUpRight size={16} aria-hidden="true" />
                      </SmartLink>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {education.length > 0 && (
            <section>
              <h3>Education</h3>
              <ul className={styles.list}>
                {education.map((item) => (
                  <li key={item.id}>
                    <div>
                      <b>{item.degree}</b>
                      <span>{item.school}</span>
                    </div>
                    <span className={styles.when}>{item.finished}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </Part>
  );
}
