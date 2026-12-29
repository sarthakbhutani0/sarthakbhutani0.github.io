"use client";

/** Earlier versions of an entry, what changed since, and a way back. */
import { useEffect, useMemo, useState } from "react";
import { History, RotateCcw } from "@/components/icons";
import styles from "./admin.module.css";
import type { Collection, Field, Row, Values } from "./collections";
import { ask, db, messageOf } from "./db";
import { Dialog } from "./dialog";
import { diffLines, linesOf, onlyChanges } from "./diff";
import { Said, type Note } from "./screen";
import { useStore } from "./store";
import { ago, localMoment, withoutStamp } from "./text";

interface Revision {
  id: number;
  item: string;
  value: Values;
  saved_at: string;
}

const read = (kind: string, item?: string) => {
  const query = db().from("revisions").select("id, item, value, saved_at").eq("kind", kind).order("id", { ascending: false }).limit(item ? 30 : 200);
  return ask<Revision[]>(item ? query.eq("item", item) : query);
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

interface Props {
  /** The table, and which row in it. */
  kind: string;
  item: string;
  fields: Field[];
  current: Values;
  /** Puts these values in the form. Nothing is saved until the owner does. */
  onPick: (values: Values) => void;
}

export function HistoryButton(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="button small quiet" onClick={() => setOpen(true)}>
        <History size={18} aria-hidden="true" />
        History
      </button>
      {open && <Versions {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function Versions({ kind, item, fields, current, onPick, onClose }: Props & { onClose: () => void }) {
  const [versions, setVersions] = useState<Revision[] | null>(null);
  const [problem, setProblem] = useState("");
  const [chosen, setChosen] = useState(0);

  useEffect(() => {
    read(kind, item).then(setVersions, (error) => setProblem(messageOf(error)));
  }, [kind, item]);

  const version = versions?.[chosen];
  // Settings keep their fields one level down.
  const old = version && (kind === "settings" ? (version.value.value as Values) : version.value);
  const changed = useMemo(() => (old ? fields.filter((field) => field.name in old && !same(old[field.name], current[field.name])) : []), [old, fields, current]);

  return (
    <Dialog title="Earlier versions" onClose={onClose} size="huge">
      {problem && <Said note={{ text: problem, bad: true }} />}
      {versions?.length === 0 && <p>This hasn&apos;t been changed yet, so there&apos;s nothing to go back to.</p>}
      {versions && versions.length > 0 && old && (
        <div className={styles.versions}>
          <ol>
            {versions.map((entry, index) => (
              <li key={entry.id}>
                <button type="button" aria-pressed={index === chosen} onClick={() => setChosen(index)}>
                  <b>Before {localMoment(entry.saved_at)}</b>
                  <small>{ago(entry.saved_at)}</small>
                </button>
              </li>
            ))}
          </ol>
          <div>
            <div className={styles.buttons}>
              <button
                type="button"
                className="button small"
                disabled={changed.length === 0}
                onClick={() => {
                  onPick(Object.fromEntries(changed.map((field) => [field.name, old[field.name]])));
                  onClose();
                }}
              >
                <RotateCcw size={17} aria-hidden="true" />
                Go back to this
              </button>
              <p className={styles.help}>{changed.length === 0 ? "Exactly what's in the form now." : "Fills the form with it. You can still look it over before saving."}</p>
            </div>
            {changed.map((field) => (
              <Change key={field.name} label={field.label} before={old[field.name]} after={current[field.name]} />
            ))}
          </div>
        </div>
      )}
    </Dialog>
  );
}

function Change({ label, before, after }: { label: string; before: unknown; after: unknown }) {
  const lines = useMemo(() => onlyChanges(diffLines(linesOf(before), linesOf(after))), [before, after]);
  return (
    <section className={styles.change}>
      <h3>{label}</h3>
      <div>
        {lines.map((line, index) =>
          line.kind === "gap" ? (
            <p key={index} className={styles.gap}>
              {line.lines} {line.lines === 1 ? "line" : "lines"} the same
            </p>
          ) : (
            <p key={index} data-kind={line.kind}>
              {line.kind !== "same" && <span className="visually-hidden">{line.kind === "gone" ? "Then: " : "Now: "}</span>}
              {line.text || " "}
            </p>
          ),
        )}
      </div>
    </section>
  );
}

/** Deleted entries can come back too, for as long as the history has them. */
export function Deleted({ collection }: { collection: Collection }) {
  const { rows, save } = useStore();
  const [found, setFound] = useState<Revision[] | null>(null);
  const [note, setNote] = useState<Note>({ text: "" });
  const gone = found?.filter((entry, index) => found.findIndex((other) => other.item === entry.item) === index && !rows[collection.name].some((row) => row.id === entry.item));

  const look = () => read(collection.name).then(setFound, (error) => setNote({ text: messageOf(error), bad: true }));
  const bringBack = async (entry: Revision) => {
    try {
      const row = await save(collection.name, withoutStamp(entry.value));
      setNote({ text: `“${collection.title(row)}” is back.` });
    } catch (error) {
      setNote({ text: messageOf(error), bad: true });
    }
  };

  return (
    <details className={styles.deleted} onToggle={(event) => event.currentTarget.open && void look()}>
      <summary>Deleted {collection.one}s</summary>
      {gone?.length === 0 && <p className={styles.help}>Nothing here. Whatever you delete can be brought back from this list.</p>}
      <ul className={styles.list}>
        {gone?.map((entry) => (
          <li key={entry.id}>
            <div>
              <strong>{collection.title(entry.value as Row)}</strong>
              <span>Deleted {ago(entry.saved_at)}</span>
            </div>
            <button type="button" className="button small quiet" onClick={() => void bringBack(entry)}>
              Bring it back
            </button>
          </li>
        ))}
      </ul>
      <Said note={note} />
    </details>
  );
}
