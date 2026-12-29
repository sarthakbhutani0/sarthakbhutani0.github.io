"use client";

import Link from "next/link";
import { useMemo, useState, type CSSProperties } from "react";
import { useContent } from "@/components/content-provider";
import { ArrowRight, Search } from "@/components/icons";
import { Tint } from "@/components/module/module";
import { AREA_COLOURS } from "@/lib/areas";
import { LEVELS } from "@/lib/content/kinds";
import type { Level, Skill, SkillGroup } from "@/lib/content/schema";
import { LEVEL, Mark } from "./level";
import { SkillChip } from "./skill-chip";
import styles from "./skills.module.css";

/** Every skill there is, in a list you can search, sort by level and talk to. */
export function SkillWall() {
  const { skill_groups, settings } = useContent();
  const [level, setLevel] = useState<Level | null>(null);
  const [typed, setTyped] = useState("");
  const [grown, setGrown] = useState<ReadonlySet<string>>(new Set());
  const words = typed.trim().toLowerCase();

  const all = useMemo(() => skill_groups.flatMap((group) => group.skills), [skill_groups]);
  const wanted = (skill: Skill, group: SkillGroup) =>
    (!level || skill.level === level) && (!words || `${skill.name} ${group.name} ${skill.note}`.toLowerCase().includes(words));
  const found = skill_groups.reduce((sum, group) => sum + group.skills.filter((skill) => wanted(skill, group)).length, 0);
  const sifting = Boolean(level || words);

  const areas = settings.areas.list
    .map((area) => ({ ...area, groups: skill_groups.filter((group) => group.area === area.id) }))
    .filter(({ groups }) => groups.some((group) => group.skills.some((skill) => wanted(skill, group))));

  return (
    <div>
      <div className={styles.bar}>
        <label className={styles.search}>
          <Search size={18} aria-hidden="true" />
          <span className="visually-hidden">Find a skill</span>
          <input type="search" value={typed} onChange={(event) => setTyped(event.target.value)} placeholder="Find a skill" autoComplete="off" spellCheck={false} />
        </label>
        <div className={styles.levels} role="group" aria-label="Show">
          <button type="button" aria-pressed={level === null} onClick={() => setLevel(null)}>
            Everything <b>{all.length}</b>
          </button>
          {LEVELS.map((name) => {
            const count = all.filter((skill) => skill.level === name).length;
            return count > 0 ? (
              <button key={name} type="button" aria-pressed={level === name} onClick={() => setLevel(level === name ? null : name)}>
                <Mark level={name} />
                {LEVEL[name]} <b>{count}</b>
              </button>
            ) : null;
          })}
        </div>
      </div>
      {/* With only a keyboard, every skill is a stop on the way to the rest of the page. */}
      <a href="#after-skills" className="skip">
        Skip all {all.length} skills
      </a>
      <p className={sifting ? styles.count : "visually-hidden"} role="status">
        {sifting && found > 0 && `${found} of ${all.length}`}
      </p>

      {found === 0 && (
        <p className={styles.none}>
          <span className="sign">
            <Search size={24} aria-hidden="true" />
          </span>
          <span>
            {words ? <>Nothing here called “{typed.trim()}”. Yet.</> : "Nothing in this group."} {settings.site.questions_open && <Link href="/ask/">Ask me about it?</Link>}
          </span>
        </p>
      )}

      <div className={styles.areas}>
        {areas.map(({ id, name, intro, groups }) => {
          const count = groups.reduce((sum, group) => sum + group.skills.length, 0);
          return (
            <section key={id} className={`split ${styles.area}`} style={{ "--tint": AREA_COLOURS[id] } as CSSProperties} data-open={sifting || grown.has(id) || undefined}>
              <div className={styles.about}>
                <h3>
                  <Link href={`/skills/${id}/`}>
                    <Tint color={AREA_COLOURS[id]} />
                    {name}
                    <ArrowRight size={20} aria-hidden="true" />
                  </Link>
                </h3>
                {!sifting && <p>{intro}</p>}
              </div>
              <div className={styles.groups} onFocus={() => setGrown((now) => (now.has(id) ? now : new Set(now).add(id)))}>
                {groups.map((group) => (
                  <div key={group.id} hidden={!group.skills.some((skill) => wanted(skill, group))}>
                    <h4>{group.name}</h4>
                    <ul className={styles.chips}>
                      {group.skills.map((skill) => (
                        <SkillChip key={skill.name} skill={skill} area={group.area} hidden={!wanted(skill, group)} />
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              {count > 14 && (
                <button type="button" className={`button quiet small ${styles.grow}`} onClick={() => setGrown(new Set(grown).add(id))}>
                  Show all {count}
                </button>
              )}
            </section>
          );
        })}
      </div>
      <span id="after-skills" />
    </div>
  );
}
