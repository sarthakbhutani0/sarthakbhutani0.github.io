"use client";

import { useId, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "@/components/icons";
import { Tint } from "@/components/module/module";
import { AREA_COLOURS, AREAS, type Area } from "@/lib/areas";
import type { SECTIONS } from "@/lib/content/kinds";
import type { AreaInfo, DrillScript, Link, SectionId, Skill } from "@/lib/content/schema";
import { SITE_URL } from "@/lib/site";
import { slugify } from "@/lib/slug";
import styles from "./admin.module.css";
import { AreasField, SkillsField } from "./big-fields";
import { collectionNamed, type CollectionName, type Field, type Values } from "./collections";
import { MarkdownField } from "./markdown-field";
import { FileField } from "./media";
import { ScriptField } from "./script-field";
import { useStore } from "./store";
import { fromLocalInput, toLocalInput } from "./text";

export interface FormProps {
  fields: Field[];
  values: Values;
  errors: Record<string, string>;
  /** Longest text the schema allows, by field name. */
  limits: Record<string, number>;
  onChange: (changes: Values) => void;
}

export function Fields({ fields, values, errors, limits, onChange }: FormProps) {
  return fields.map((field) => (
    <FieldRow key={field.name} field={field} value={values[field.name]} error={errors[field.name]} limit={limits[field.name]} values={values} onChange={onChange} />
  ));
}

interface RowProps {
  field: Field;
  value: unknown;
  values: Values;
  error?: string;
  limit?: number;
  onChange: (changes: Values) => void;
}

/** Fields made of several controls get a group name; the rest get a plain label. */
const GROUPS = new Set<Field["kind"]>(["area", "choice", "link", "links", "sections", "file", "areas", "skills", "script"]);

function FieldRow({ field, value, values, error, limit, onChange }: RowProps) {
  const id = `field-${field.name}`;
  const about = [field.help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  const set = (next: unknown) => onChange({ [field.name]: next });
  const shared = { id, "aria-describedby": about, "aria-invalid": error ? true : undefined, maxLength: limit };
  const group = GROUPS.has(field.kind);

  if (field.kind === "switch") {
    return (
      <div className={styles.field}>
        <label className={styles.switch}>
          <input type="checkbox" role="switch" checked={Boolean(value)} onChange={(event) => set(event.target.checked)} {...shared} maxLength={undefined} />
          {field.label}
        </label>
        {field.help && <p id={`${id}-help`} className={styles.help}>{field.help}</p>}
      </div>
    );
  }

  return (
    <div className={styles.field} role={group ? "group" : undefined} aria-labelledby={group ? `${id}-label` : undefined} data-bad={error ? true : undefined}>
      <div className={styles.label}>
        {group ? <span id={`${id}-label`}>{field.label}</span> : <label htmlFor={id}>{field.label}</label>}
        {typeof value === "string" && limit !== undefined && value.length > limit * 0.8 && (
          <span className={styles.help}>
            {value.length} of {limit}
          </span>
        )}
      </div>
      {error && <p id={`${id}-error`} className={styles.bad}>{error}</p>}
      <Control field={field} value={value} values={values} set={set} shared={shared} />
      {field.help && <p id={`${id}-help`} className={styles.help}>{field.help}</p>}
    </div>
  );
}

export interface Shared {
  id: string;
  "aria-describedby": string | undefined;
  "aria-invalid": boolean | undefined;
  maxLength: number | undefined;
}

/** As many lines as it needs, and never fewer than this. */
export const tall = (rows: number) => ({ rows, style: { "--rows": rows } as CSSProperties });

function Control({ field, value, values, set, shared }: { field: Field; value: unknown; values: Values; set: (next: unknown) => void; shared: Shared }): ReactNode {
  switch (field.kind) {
    case "text":
      return <input type="text" value={String(value ?? "")} onChange={(e) => set(e.target.value)} {...shared} />;
    case "textarea":
      return <textarea {...tall(field.rows)} value={String(value ?? "")} onChange={(e) => set(e.target.value)} {...shared} />;
    case "markdown":
      return <MarkdownField value={String(value ?? "")} onChange={set} shared={shared} label={field.label} outlines={field.outlines} />;
    case "date":
      return <input type="date" value={String(value ?? "")} onChange={(e) => set(e.target.value || null)} {...shared} />;
    case "moment":
      return <input type="datetime-local" value={toLocalInput(value as string | null)} onChange={(e) => set(fromLocalInput(e.target.value))} {...shared} />;
    case "number":
      return <input type="number" value={value === null ? "" : Number(value)} onChange={(e) => set(e.target.value === "" ? null : Number(e.target.value))} {...shared} />;
    case "lines":
      return <LinesField value={value as string[]} rows={field.rows} onChange={set} shared={shared} />;
    case "chips":
      return <ChipsField value={value as string[]} onChange={set} shared={shared} label={field.label} />;
    case "slug":
      return (
        <div className={styles.slug}>
          <span aria-hidden="true">{field.prefix}</span>
          <input
            type="text"
            value={String(value ?? "")}
            onChange={(e) => set(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"))}
            onBlur={(e) => set(slugify(e.target.value) || slugify(String(values[field.from] ?? "")))}
            title={`${SITE_URL}${field.prefix}${value}/`}
            {...shared}
          />
        </div>
      );
    case "area":
      return <AreaChoice name={shared.id} value={value as Area} onChange={set} />;
    case "choice":
      return <Choices name={shared.id} value={String(value)} options={field.options} onChange={(next) => set(field.numeric ? Number(next) : next)} />;
    case "pick":
      return <PickField value={value as string | null} from={field.from} none={field.none} onChange={set} shared={shared} />;
    case "suggest":
      return <SuggestField name={field.name} value={String(value ?? "")} from={field.from} onChange={set} shared={shared} />;
    case "link":
      return <LinkInputs value={value as Link} onChange={set} name={field.label} />;
    case "links":
      return <LinksField value={value as Link[]} onChange={set} />;
    case "sections":
      return <SectionsField value={value as Section[]} onChange={set} />;
    case "skills":
      return <SkillsField value={value as Skill[]} area={values.area as Area} onChange={set} />;
    case "areas":
      return <AreasField value={value as AreaInfo[]} onChange={set} />;
    case "script":
      return <ScriptField value={value as DrillScript} drill={values} onChange={set} />;
    case "file":
      return <FileField value={String(value ?? "")} accept={field.accept} onChange={set} />;
  }
}

/** One entry per line. Empty lines are dropped, but only once you leave the box. */
export function LinesField({ value, rows, onChange, shared, mono }: { value: string[]; rows: number; onChange: (next: string[]) => void; shared: Partial<Shared> & { "aria-label"?: string }; mono?: boolean }) {
  const [typing, setTyping] = useState<string | null>(null);
  const clean = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);
  return (
    <textarea
      {...tall(rows)}
      className={mono ? styles.mono : undefined}
      spellCheck={!mono}
      value={typing ?? value.join("\n")}
      onChange={(e) => {
        setTyping(e.target.value);
        onChange(clean(e.target.value));
      }}
      onBlur={() => setTyping(null)}
      {...shared}
      maxLength={undefined}
    />
  );
}

export function ChipsField({ value, onChange, shared, label, placeholder = "Type one and press Enter" }: { value: string[]; onChange: (next: string[]) => void; shared: Partial<Shared>; label: string; placeholder?: string }) {
  const [text, setText] = useState("");

  const add = (typed: string) => {
    const fresh = typed.split(",").map((item) => item.trim()).filter((item) => item && !value.includes(item));
    if (fresh.length > 0) onChange([...value, ...new Set(fresh)]);
    setText("");
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      add(text);
    } else if (event.key === "Backspace" && text === "" && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div className={styles.chips}>
      <ul aria-label={label}>
        {value.map((item) => (
          <li key={item}>
            {item}
            <button type="button" onClick={() => onChange(value.filter((other) => other !== item))} aria-label={`Remove ${item}`}>
              <X size={14} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <input
        type="text"
        value={text}
        placeholder={placeholder}
        aria-label={shared.id ? undefined : label}
        onChange={(e) => (e.target.value.includes(",") ? add(e.target.value) : setText(e.target.value))}
        onKeyDown={onKeyDown}
        onBlur={() => add(text)}
        {...shared}
        maxLength={undefined}
      />
    </div>
  );
}

export function Choices({ name, value, options, onChange }: { name: string; value: string; options: Record<string, string>; onChange: (next: string) => void }) {
  return (
    <div className={styles.choices}>
      {Object.entries(options).map(([key, label], index) => (
        <label key={key}>
          <input type="radio" id={index === 0 ? name : undefined} name={name} checked={value === key} onChange={() => onChange(key)} />
          {label}
        </label>
      ))}
    </div>
  );
}

/** The six areas, each with its colour. Their names are content, so they come from the settings. */
function AreaChoice({ name, value, onChange }: { name: string; value: Area; onChange: (next: Area) => void }) {
  const { settings } = useStore();
  const list = settings.areas.value.list as AreaInfo[];
  return (
    <div className={styles.choices}>
      {AREAS.map((area, index) => (
        <label key={area}>
          <input type="radio" id={index === 0 ? name : undefined} name={name} checked={value === area} onChange={() => onChange(area)} />
          <Tint color={AREA_COLOURS[area]} />
          {list.find((item) => item.id === area)?.name ?? area}
        </label>
      ))}
    </div>
  );
}

function PickField({ value, from, none, onChange, shared }: { value: string | null; from: CollectionName; none: string; onChange: (next: string | null) => void; shared: Shared }) {
  const { rows } = useStore();
  const { title, sort } = collectionNamed(from);
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} {...shared}>
      <option value="">{none}</option>
      {[...rows[from]].sort(sort).map((row) => (
        <option key={row.id} value={row.id}>
          {title(row)}
        </option>
      ))}
    </select>
  );
}

function SuggestField({ name, value, from, onChange, shared }: { name: string; value: string; from: CollectionName; onChange: (next: string) => void; shared: Shared }) {
  const { rows } = useStore();
  const list = useId();
  const used = [...new Set(rows[from].map((row) => String(row[name] ?? "")).filter(Boolean))].sort();
  return (
    <>
      <input type="text" list={list} value={value} onChange={(e) => onChange(e.target.value)} {...shared} />
      <datalist id={list}>
        {used.map((item) => (
          <option key={item} value={item} />
        ))}
      </datalist>
    </>
  );
}

function LinkInputs({ value, onChange, name }: { value: Link; onChange: (next: Link) => void; name: string }) {
  return (
    <div className={styles.linkInputs}>
      <input type="text" value={value.label} placeholder="Text" aria-label={`${name}: text`} maxLength={60} onChange={(e) => onChange({ ...value, label: e.target.value })} />
      <input type="text" value={value.url} placeholder="https:// or /page/" aria-label={`${name}: address`} maxLength={500} onChange={(e) => onChange({ ...value, url: e.target.value.trim() })} />
    </div>
  );
}

function LinksField({ value, onChange }: { value: Link[]; onChange: (next: Link[]) => void }) {
  return (
    <div className={styles.stack}>
      {value.map((link, index) => (
        // Links have no id of their own, and are only ever added at the end.
        <div key={index} className={styles.row}>
          <LinkInputs value={link} name={`Link ${index + 1}`} onChange={(next) => onChange(value.map((item, i) => (i === index ? next : item)))} />
          <button type="button" className={styles.icon} onClick={() => onChange(value.filter((_, i) => i !== index))} aria-label={`Remove link ${index + 1}`}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      ))}
      <AddButton onClick={() => onChange([...value, { label: "", url: "" }])}>Add a link</AddButton>
    </div>
  );
}

export const AddButton = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button type="button" className={styles.add} onClick={onClick}>
    <Plus size={18} aria-hidden="true" />
    {children}
  </button>
);

interface Section {
  id: SectionId;
  title: string;
  intro: string;
  visible: boolean;
}

const HOLDS: Record<SectionId, string> = {
  work: "Work and projects", labs: "Things to play with", skills: "Skills", certifications: "Certifications", writing: "Newest posts", questions: "Questions and answers", contact: "Contact form and links",
} satisfies Record<(typeof SECTIONS)[number], string>;

function SectionsField({ value, onChange }: { value: Section[]; onChange: (next: Section[]) => void }) {
  const edit = (index: number, changes: Partial<Section>) => onChange(value.map((item, i) => (i === index ? { ...item, ...changes } : item)));
  return (
    <ol className={styles.cards}>
      {value.map((section, index) => (
        <li key={section.id} data-off={!section.visible || undefined}>
          <div className={styles.cardHead}>
            <label className={styles.switch}>
              <input type="checkbox" role="switch" checked={section.visible} onChange={(e) => edit(index, { visible: e.target.checked })} />
              {HOLDS[section.id]}
            </label>
            <MoveButtons index={index} length={value.length} name={HOLDS[section.id]} onMove={(to) => onChange(moved(value, index, to))} />
          </div>
          <input type="text" value={section.title} maxLength={60} aria-label={`${HOLDS[section.id]}: heading`} placeholder="Heading" onChange={(e) => edit(index, { title: e.target.value })} />
          <input type="text" value={section.intro} maxLength={300} aria-label={`${HOLDS[section.id]}: line under the heading`} placeholder="Line under the heading (optional)" onChange={(e) => edit(index, { intro: e.target.value })} />
        </li>
      ))}
    </ol>
  );
}

export function moved<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export function MoveButtons({ index, length, name, onMove }: { index: number; length: number; name: string; onMove: (to: number) => void }) {
  return (
    <span className={styles.move}>
      <button type="button" className={styles.icon} disabled={index === 0} onClick={() => onMove(index - 1)} aria-label={`Move ${name} up`}>
        <ArrowUp size={17} aria-hidden="true" />
      </button>
      <button type="button" className={styles.icon} disabled={index === length - 1} onClick={() => onMove(index + 1)} aria-label={`Move ${name} down`}>
        <ArrowDown size={17} aria-hidden="true" />
      </button>
    </span>
  );
}
