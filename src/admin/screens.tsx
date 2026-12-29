"use client";

/** The list of a kind of entry, the editor for one entry, and the editor for a settings page. */
import { useMemo, useState, type ReactNode } from "react";
import type { z } from "zod";
import { ArrowLeft, FileText, Plus, Share2 } from "@/components/icons";
import { Tint } from "@/components/module/module";
import { Pattern } from "@/components/pattern/pattern";
import { Mark } from "@/components/skills/level";
import { AREA_COLOURS, type Area } from "@/lib/areas";
import type { Skill } from "@/lib/content/schema";
import { slugify } from "@/lib/slug";
import styles from "./admin.module.css";
import { isScheduled, settingsScreens, type Collection, type Row, type SettingsScreen, type Values } from "./collections";
import { messageOf } from "./db";
import { useConfirm } from "./dialog";
import { useDraft, type Kept, type Status } from "./draft";
import { Fields, moved, MoveButtons } from "./fields";
import { Deleted, HistoryButton } from "./history";
import { clearAway } from "./publishing";
import { go, setUnsaved, settle } from "./router";
import { Light, Said, Screen, ViewLink } from "./screen";
import { ShareDialog } from "./share";
import { useStore } from "./store";
import { ago, count, localMoment } from "./text";

/** Longest text each field allows, read from the same schema that checks it. */
function limitsOf(schema: z.ZodType): Record<string, number> {
  const shape = (schema as z.ZodObject).shape as Record<string, { maxLength?: number | null }>;
  return Object.fromEntries(Object.entries(shape).flatMap(([name, field]) => (field.maxLength ? [[name, field.maxLength]] : [])));
}

export function ListScreen({ collection }: { collection: Collection }) {
  const { rows, reorder } = useStore();
  const [problem, setProblem] = useState("");
  const { sort, groups } = collection;
  const list = useMemo(
    () => [...rows[collection.name]].sort(sort ?? ((a, b) => Number(a.position) - Number(b.position))),
    [rows, collection.name, sort],
  );

  const move = async (from: number, to: number) => {
    setProblem("");
    try {
      await reorder(collection.name, moved(list, from, to).map((row) => row.id));
    } catch (error) {
      setProblem(messageOf(error));
    }
  };

  const item = (row: Row, index: number) => (
    <li key={row.id}>
      <a href={`#/${collection.path}/${row.id}`}>
        {collection.art ? <Pattern name={String(row.slug)} area={row.area as Area} rows={4} columns={6} className={styles.thumb} /> : <Tint color={AREA_COLOURS[(row.area as Area) ?? collection.area]} />}
        <span>
          <strong>{collection.title(row)}</strong>
          <span>{collection.detail(row)}</span>
          {collection.name === "skill_groups" && (
            <span className={styles.marks} style={{ color: AREA_COLOURS[row.area as Area] }} aria-hidden="true">
              {(row.skills as Skill[]).map((skill, i) => (
                <Mark key={i} level={skill.level} />
              ))}
            </span>
          )}
        </span>
        {collection.state(row) && <span className={styles.state}>{collection.state(row)}</span>}
      </a>
      {!sort && <MoveButtons index={index} length={list.length} name={collection.title(row)} onMove={(to) => void move(index, to)} />}
    </li>
  );

  return (
    <Screen
      title={collection.many}
      intro={collection.intro}
      art={{ name: collection.many, area: collection.area }}
      actions={
        <a href={`#/${collection.path}/new`} className="button small">
          <Plus size={18} aria-hidden="true" />
          New {collection.one}
        </a>
      }
    >
      {problem && <Said note={{ text: problem, bad: true }} />}
      {list.length === 0 && <p>Nothing here yet.</p>}
      {groups
        ? groups.titles.map((title) => {
            const inside = list.filter((row) => groups.of(row) === title);
            return inside.length === 0 ? null : (
              <section key={title}>
                <h2>
                  {title} <small>{inside.length}</small>
                </h2>
                <ul className={styles.list}>{inside.map(item)}</ul>
              </section>
            );
          })
        : list.length > 0 && <ul className={styles.list}>{list.map(item)}</ul>}
      {collection.name !== "questions" && <Deleted collection={collection} />}
    </Screen>
  );
}

export function EntryScreen({ collection, id }: { collection: Collection; id: string }) {
  const { rows } = useStore();
  const existing = rows[collection.name].find((row) => row.id === id);
  const [fresh] = useState<Row>(() => ({
    ...collection.blank,
    ...("position" in collection.blank && { position: Math.max(0, ...rows[collection.name].map((row) => Number(row.position))) + 1 }),
    ...(collection.name === "questions" && { created_at: new Date().toISOString() }),
    id: crypto.randomUUID(),
    updated_at: new Date().toISOString(),
  }));

  if (!existing && id !== "new" && id !== fresh.id) {
    return (
      <Screen title={`This ${collection.one} isn't here any more`}>
        <p>
          <a href={`#/${collection.path}`}>Back to {collection.many.toLowerCase()}</a>
        </p>
      </Screen>
    );
  }
  return <EntryForm collection={collection} stored={existing ?? fresh} isNew={!existing} />;
}

/** Saves with its button or with Ctrl+S. */
function SaveForm({ onSave, children }: { onSave: () => void; children: ReactNode }) {
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
      onKeyDown={(event) => {
        if (!(event.metaKey || event.ctrlKey) || event.key !== "s") return;
        event.preventDefault();
        onSave();
      }}
    >
      {children}
    </form>
  );
}

/** Work that was typed but never saved, from before the page closed. */
function Unsaved({ found, answer }: { found: Kept; answer: (bringBack: boolean) => void }) {
  return (
    <div className={styles.found} role="status">
      <p>
        <Light busy /> <strong>You left something here {ago(found.at)}.</strong> It was never saved, but this browser kept it.
      </p>
      <div className={styles.buttons}>
        <button type="button" className="button small" onClick={() => answer(true)}>
          Bring it back
        </button>
        <button type="button" className="button small quiet" onClick={() => answer(false)}>
          Throw it away
        </button>
      </div>
    </div>
  );
}

/** Stays in reach however long the form is. */
function Dock({ status, dirty, children }: { status: Status; dirty: boolean; children: ReactNode }) {
  const text = status.text || (dirty ? "Not saved yet" : "");
  return (
    <div className={styles.dock}>
      <p role={status.kind === "failed" ? "alert" : "status"}>
        {text && <Light off={status.kind === "failed"} busy={dirty || status.kind === "saving"} blink={status.kind === "saving"} />}
        {text}
      </p>
      {children}
    </div>
  );
}

/** Said when something was live and isn't any more. The address keeps answering until the pages are built again. */
const OFF = "Taken off the site. Its page is cleared away with the next rebuild, usually within the hour.";

/** `stored` is the entry as the database has it. A new one isn't there yet. */
function EntryForm({ collection, stored, isNew }: { collection: Collection; stored: Row; isNew: boolean }) {
  const store = useStore();
  const confirm = useConfirm();
  const [created, setCreated] = useState(!isNew);
  const [sharing, setSharing] = useState(false);
  const { schema, name, path, one, publishing } = collection;
  const limits = useMemo(() => limitsOf(schema), [schema]);
  const all = useMemo(() => [...collection.fields, ...collection.side], [collection]);

  const write = useMemo(
    () => async (values: Row) => {
      const row = await store.save(name, created ? values : { ...values, updated_at: undefined });
      if (!created) {
        setCreated(true);
        settle(`${path}/${row.id}`);
      }
      return row;
    },
    [store, name, path, created],
  );
  const { draft, dirty, errors, status, change, save, found, answer } = useDraft<Row>(`${path}/${isNew ? "new" : stored.id}`, stored, schema, write);

  const isLive = (row: Values) => (publishing ? row.status === publishing.shown : row.visible !== false);
  const live = isLive(draft);
  const busy = status.kind === "saving";
  const unchanged = created && !dirty;
  const slugField = all.find((field) => field.kind === "slug");
  const seen = created && collection.address && isLive(stored) && !isScheduled(stored) ? collection.address(stored) : null;

  /** Until an entry is live, its address follows its title. */
  const onChange = (changes: Values) => {
    if (slugField?.kind === "slug" && slugField.from in changes && (!created || (publishing && !live))) {
      const before = slugify(String(draft[slugField.from] ?? ""));
      if (draft.slug === before || draft.slug === "") changes = { ...changes, slug: slugify(String(changes[slugField.from])) };
    }
    change(changes);
  };

  const saveChanges = async () => {
    if (busy || unchanged) return;
    if (seen && collection.address && slugField && stored.slug !== draft.slug) {
      const sure = await confirm({
        title: "Change the address?",
        text: `Links to ${seen} will stop working, including any that people have shared.`,
        yes: "Change the address",
      });
      if (!sure) return;
    }
    const down = created && isLive(stored) && !live;
    const done = isScheduled(draft) ? `Saved. It goes live ${localMoment(String(draft.published_at))}.` : live ? "Saved. It's on the site now." : down ? OFF : "Saved";
    if ((await save({}, done)) && down) void clearAway();
  };

  const unpublish = async () => {
    if (await save({ status: publishing!.waiting }, OFF)) void clearAway();
  };

  const publish = () => {
    const stamp = publishing!.stamp;
    if (name === "questions" && !String(draft.answer).trim()) {
      document.getElementById("field-answer")?.focus();
      return void confirm({ title: "There's no answer yet", text: "Write one first. It can be short.", yes: "All right", no: "Close", calm: true });
    }
    const changes: Values = { status: publishing!.shown, ...(stamp && { [stamp]: draft[stamp] ?? new Date().toISOString() }) };
    void save(changes, isScheduled(changes) ? `Scheduled. It goes live ${localMoment(String(changes.published_at))}.` : "Published. It's on the site now.");
  };

  const remove = async () => {
    const forGood = name === "questions";
    const sure = await confirm({
      title: `Delete this ${one}?`,
      text: forGood ? "It will be gone for good, from the history too." : `You can bring it back later, from the end of the ${collection.many.toLowerCase()} list.`,
      yes: `Delete ${one}`,
    });
    if (!sure) return;
    try {
      await store.remove(name, draft.id);
      if (isLive(stored)) void clearAway();
      setUnsaved(false);
      go(`#/${path}`);
    } catch (error) {
      const again = await confirm({ title: "It wasn't deleted", text: messageOf(error), yes: "Try again", no: "Close" });
      if (again) await remove();
    }
  };

  /** A good answer is often most of a post already. */
  const makePost = async () => {
    try {
      const post = await store.save("posts", {
        id: crypto.randomUUID(), kind: "note", area: "infrastructure", tags: [], series: "", cover: "", status: "draft", published_at: null,
        slug: freeSlug(slugify(String(draft.question)).slice(0, 60).replace(/-+$/, "") || "answer", store.rows.posts),
        title: String(draft.question).slice(0, 140), summary: String(draft.question).slice(0, 300), body: String(draft.answer),
      });
      go(`#/posts/${post.id}`);
    } catch (error) {
      await confirm({ title: "That didn't work", text: messageOf(error), yes: "All right", no: "Close", calm: true });
    }
  };

  return (
    <Screen
      compact
      above={
        <a href={`#/${path}`}>
          <ArrowLeft size={17} aria-hidden="true" />
          {collection.many}
        </a>
      }
      title={created ? collection.title(draft) || "Untitled" : `New ${one}`}
      art={{ name: String((collection.art && draft.slug) || collection.many), area: (draft.area as Area) ?? collection.area }}
      actions={
        created && (
          <>
            {seen && <ViewLink path={seen} />}
            {seen && name !== "questions" && (
              <button type="button" className="button small quiet" onClick={() => setSharing(true)}>
                <Share2 size={18} aria-hidden="true" />
                Share it
              </button>
            )}
            {isScheduled(stored) && <span className={styles.state}>Goes live {localMoment(String(stored.published_at))}</span>}
            <HistoryButton kind={name} item={stored.id} fields={all} current={draft} onPick={change} />
            {name === "questions" && (
              <button type="button" className="button small quiet" onClick={() => void makePost()}>
                <FileText size={18} aria-hidden="true" />
                Turn it into a post
              </button>
            )}
          </>
        )
      }
    >
      {found && <Unsaved found={found} answer={answer} />}
      <SaveForm onSave={() => void saveChanges()}>
        <div className={styles.columns}>
          <div>
            <Fields fields={collection.fields} values={draft} errors={errors} limits={limits} onChange={onChange} />
          </div>
          <div className={styles.side}>
            <Fields fields={collection.side} values={draft} errors={errors} limits={limits} onChange={onChange} />
          </div>
        </div>
        <Dock status={status} dirty={dirty}>
          {created && (
            <button type="button" className={styles.dockLink} disabled={busy} onClick={() => void remove()}>
              Delete
            </button>
          )}
          {name === "questions" && draft.status === "new" && created && (
            <button type="button" className={styles.dockLink} disabled={busy} onClick={() => void save({ status: "archived" }, "Put away. Nobody will see it.")}>
              Put it away
            </button>
          )}
          {publishing && live && (
            <button type="button" className={styles.dockLink} disabled={busy} onClick={() => void unpublish()}>
              {publishing.unpublish}
            </button>
          )}
          {publishing && !live ? (
            <>
              <button type="submit" className={styles.dockLink} disabled={busy || unchanged}>
                {publishing.keep}
              </button>
              <button type="button" className={styles.dockButton} disabled={busy} onClick={publish}>
                {isScheduled({ ...draft, status: "published" }) ? "Schedule" : publishing.publish}
              </button>
            </>
          ) : (
            <button type="submit" className={styles.dockButton} disabled={busy || unchanged}>
              Save
            </button>
          )}
        </Dock>
      </SaveForm>
      {sharing && seen && <ShareDialog path={seen} title={collection.title(stored)} summary={String(stored.summary ?? "")} tags={(stored.tags as string[] | undefined) ?? []} onClose={() => setSharing(false)} />}
    </Screen>
  );
}

const freeSlug = (wanted: string, taken: Row[]) => {
  let slug = wanted;
  for (let n = 2; taken.some((row) => row.slug === slug); n++) slug = `${wanted}-${n}`;
  return slug;
};

/** Starts a post from nothing but a title, for thoughts that would be gone by tomorrow. */
export function JotDown() {
  const store = useStore();
  const [problem, setProblem] = useState("");
  const drafts = store.rows.posts.filter((row) => row.status === "draft").length;
  return (
    <form
      className={styles.jot}
      onSubmit={(event) => {
        event.preventDefault();
        const title = String(new FormData(event.currentTarget).get("title")).trim();
        if (!title) return;
        setProblem("");
        store
          .save("posts", {
            id: crypto.randomUUID(), kind: "note", area: "infrastructure", tags: [], series: "", cover: "", status: "draft", published_at: null,
            slug: freeSlug(slugify(title).slice(0, 70).replace(/-+$/, "") || "note", store.rows.posts), title: title.slice(0, 140), summary: title.slice(0, 300), body: "",
          })
          .then((post) => go(`#/posts/${post.id}`), (error) => setProblem(messageOf(error)));
      }}
    >
      <label htmlFor="jot">What did you learn today?</label>
      <div>
        <input id="jot" name="title" type="text" maxLength={140} autoComplete="off" placeholder="Why the pod was stuck" />
        <button type="submit" className="button small">
          Start a draft
        </button>
      </div>
      {problem ? <Said note={{ text: problem, bad: true }} /> : <p className={styles.help}>{drafts > 0 ? <a href="#/posts">{count(drafts, "draft")} waiting already</a> : "It becomes a draft. Nobody sees it until you publish."}</p>}
    </form>
  );
}

export function SettingsForm({ name }: { name: string }) {
  const screen = settingsScreens[name]!;
  return <SettingsFields key={name} name={name} screen={screen} />;
}

function SettingsFields({ name, screen }: { name: string; screen: SettingsScreen }) {
  const store = useStore();
  const current = store.settings[screen.key];
  const [updatedAt, setUpdatedAt] = useState(current.updated_at);
  const limits = useMemo(() => limitsOf(screen.schema), [screen.schema]);
  const write = useMemo(
    () => async (values: Values) => {
      const row = await store.saveSettings(screen.key, values, updatedAt);
      setUpdatedAt(row.updated_at);
      return row.value;
    },
    [store, screen.key, updatedAt],
  );
  const { draft, dirty, errors, status, change, save, found, answer } = useDraft<Values>(`settings/${name}`, current.value, screen.schema, write);

  const saveChanges = () => {
    if (dirty && status.kind !== "saving") void save({}, "Saved. It's on the site now.");
  };

  return (
    <>
      {found && <Unsaved found={found} answer={answer} />}
      <SaveForm onSave={saveChanges}>
        <div className={styles.narrow}>
          <Fields fields={screen.fields} values={draft} errors={errors} limits={limits} onChange={change} />
        </div>
        <Dock status={status} dirty={dirty}>
          <button type="submit" className={styles.dockButton} disabled={status.kind === "saving" || !dirty}>
            Save
          </button>
        </Dock>
      </SaveForm>
      <div className={styles.under}>
        <HistoryButton kind="settings" item={screen.key} fields={screen.fields} current={draft} onPick={change} />
      </div>
    </>
  );
}

export function SettingsScreenView({ name }: { name: string }) {
  const { title, intro, address, area } = settingsScreens[name]!;
  return (
    <Screen title={title} intro={intro} art={{ name: title, area }} actions={address && <ViewLink path={address} />}>
      <SettingsForm name={name} />
    </Screen>
  );
}
