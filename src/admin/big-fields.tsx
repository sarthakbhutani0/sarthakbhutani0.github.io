"use client";

/** The editors for lists whose items have several parts: skills, and the six areas. */
import { useEffect, useRef, useState } from "react";
import { X } from "@/components/icons";
import { Tint } from "@/components/module/module";
import { Mark } from "@/components/skills/level";
import { AREA_COLOURS, type Area } from "@/lib/areas";
import type { AreaInfo, Level, Skill } from "@/lib/content/schema";
import styles from "./admin.module.css";
import { AddButton, moved, MoveButtons, tall } from "./fields";
import { MarkdownField } from "./markdown-field";
import { useStore } from "./store";

const LEVEL_NAMES: Record<Level, string> = {
  work: "Used at work",
  built: "Built something with it",
  exam: "Passed an exam or course",
  learning: "Still learning",
};

export function SkillsField({ value, area, onChange }: { value: Skill[]; area: Area; onChange: (next: Skill[]) => void }) {
  const { rows } = useStore();
  const list = useRef<HTMLOListElement>(null);
  const [added, setAdded] = useState(0);
  const boxes = [...rows.experience].sort((a, b) => String(b.started_on).localeCompare(String(a.started_on)));
  const edit = (index: number, changes: Partial<Skill>) => onChange(value.map((item, i) => (i === index ? { ...item, ...changes } : item)));

  useEffect(() => {
    if (added > 0) list.current?.querySelector<HTMLInputElement>("li:last-child input")?.focus();
  }, [added]);

  return (
    <div className={styles.stack}>
      <ol ref={list} className={styles.cards}>
        {value.map((skill, index) => {
          const name = skill.name || `Skill ${index + 1}`;
          return (
            // Skills have no id of their own. Their place in the list is who they are.
            <li key={index} className={styles.skill}>
              <span className={styles.level} style={{ color: AREA_COLOURS[area] }}>
                <Mark level={skill.level} />
              </span>
              <div className={styles.skillInputs}>
                <input type="text" value={skill.name} maxLength={40} placeholder="Name" aria-label={`${name}: name`} onChange={(e) => edit(index, { name: e.target.value })} />
                <select value={skill.level} aria-label={`${name}: how well`} onChange={(e) => edit(index, { level: e.target.value as Level })}>
                  {Object.entries(LEVEL_NAMES).map(([level, label]) => (
                    <option key={level} value={level}>
                      {label}
                    </option>
                  ))}
                </select>
                <select value={skill.box ?? ""} aria-label={`${name}: which job`} onChange={(e) => edit(index, { box: e.target.value || null })}>
                  <option value="">{skill.level === "learning" ? "No job yet" : "No job, only in the list"}</option>
                  {boxes.map((box) => (
                    <option key={box.id} value={box.id}>
                      {String(box.label)}
                    </option>
                  ))}
                </select>
                <input type="text" value={skill.note} maxLength={200} placeholder="What it says when somebody presses it" aria-label={`${name}: what it says`} onChange={(e) => edit(index, { note: e.target.value })} />
              </div>
              <div className={styles.skillButtons}>
                <button type="button" className={styles.icon} onClick={() => onChange(value.filter((_, i) => i !== index))} aria-label={`Remove ${name}`}>
                  <X size={18} aria-hidden="true" />
                </button>
                <MoveButtons index={index} length={value.length} name={name} onMove={(to) => onChange(moved(value, index, to))} />
              </div>
            </li>
          );
        })}
      </ol>
      <AddButton
        onClick={() => {
          onChange([...value, { name: "", level: "learning", note: "", box: null }]);
          setAdded(added + 1);
        }}
      >
        Add a skill
      </AddButton>
    </div>
  );
}

export function AreasField({ value, onChange }: { value: AreaInfo[]; onChange: (next: AreaInfo[]) => void }) {
  const edit = (index: number, changes: Partial<AreaInfo>) => onChange(value.map((item, i) => (i === index ? { ...item, ...changes } : item)));
  return (
    <ol className={styles.cards}>
      {value.map((area, index) => (
        <li key={area.id} className={styles.area}>
          <div className={styles.cardHead}>
            <Tint color={AREA_COLOURS[area.id]} />
            <input type="text" value={area.name} maxLength={40} aria-label={`Name of area ${index + 1}`} className={styles.areaName} onChange={(e) => edit(index, { name: e.target.value })} />
            <MoveButtons index={index} length={value.length} name={area.name} onMove={(to) => onChange(moved(value, index, to))} />
          </div>
          <textarea {...tall(2)} value={area.intro} maxLength={300} aria-label={`${area.name}: introduction`} onChange={(e) => edit(index, { intro: e.target.value })} />
          <details>
            <summary>The long text on its page</summary>
            <MarkdownField
              value={area.body}
              label={`${area.name}: long text`}
              onChange={(body) => edit(index, { body })}
              shared={{ id: `area-${area.id}`, "aria-describedby": undefined, "aria-invalid": undefined, maxLength: 8000 }}
            />
          </details>
        </li>
      ))}
    </ol>
  );
}
