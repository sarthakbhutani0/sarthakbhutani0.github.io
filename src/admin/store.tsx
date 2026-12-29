"use client";

/** All content, loaded once after signing in and kept in step with each save. */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Settings } from "@/lib/content/schema";
import styles from "./admin.module.css";
import { COLLECTION_NAMES, type CollectionName, type Row, type Values } from "./collections";
import { ask, db, messageOf } from "./db";

type SettingsRow = { key: keyof Settings; value: Values; updated_at: string };

export interface Message {
  id: string;
  name: string;
  email: string;
  body: string;
  read: boolean;
  created_at: string;
}

interface Data {
  rows: Record<CollectionName, Row[]>;
  settings: Record<keyof Settings, SettingsRow>;
  messages: Message[];
  /** When it was last read from the database. */
  at: number;
}

export interface Store extends Data {
  /** Adds or updates. Returns the row as the database has it. */
  save: (name: CollectionName, values: Values & { id?: string; updated_at?: string }) => Promise<Row>;
  remove: (name: CollectionName, id: string) => Promise<void>;
  reorder: (name: CollectionName, ids: string[]) => Promise<void>;
  saveSettings: (key: keyof Settings, value: Values, updatedAt: string) => Promise<SettingsRow>;
  markRead: (id: string, read: boolean) => Promise<void>;
  removeMessage: (id: string) => Promise<void>;
  reload: () => Promise<void>;
}

const StoreContext = createContext<Store | null>(null);

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore needs a StoreProvider above it");
  return store;
}

const changedElsewhere = () =>
  new Error("This was changed in another tab or on another device after you opened it. Copy anything you want to keep, then reload the page.");

/** Whether this session still counts. If it was ended on another device, it's back to the door. */
async function stillIn(): Promise<boolean> {
  if (await ask<boolean>(db().rpc("is_admin"))) return true;
  await db().auth.signOut({ scope: "local" });
  return false;
}

/**
 * Sends a change and returns the rows it touched. A session that has ended gets a refusal, or an
 * empty answer without any error, so both are worth a second look.
 */
async function change<T>(query: Parameters<typeof ask<T[]>>[0]): Promise<T[]> {
  let problem: unknown = null;
  try {
    const rows = await ask<T[]>(query);
    if (rows.length) return rows;
  } catch (error) {
    problem = error;
  }
  if (!(await stillIn().catch(() => true))) throw new Error("You were signed out on another device. Sign in again, then do this once more.");
  if (problem) throw problem;
  return [];
}

const PAGE = 1000;

/** Every row of a table. The database hands out a thousand at a time. */
async function readAll<T>(table: string, order: string): Promise<T[]> {
  const all: T[] = [];
  for (;;) {
    const part = await ask<T[]>((db() as SupabaseClient).from(table).select().order(order).range(all.length, all.length + PAGE - 1));
    all.push(...part);
    if (part.length < PAGE) return all;
  }
}

const readMessages = () => ask<Message[]>(db().from("messages").select().order("created_at", { ascending: false }).limit(200));

async function loadAll(): Promise<Data> {
  const [settings, messages, ...lists] = await Promise.all([
    ask<SettingsRow[]>(db().from("settings").select()),
    readMessages(),
    ...COLLECTION_NAMES.map((name) => readAll<Row>(name, "id")),
  ]);
  return {
    settings: Object.fromEntries(settings.map((row) => [row.key, row])) as Data["settings"],
    rows: Object.fromEntries(COLLECTION_NAMES.map((name, i) => [name, lists[i]])) as Data["rows"],
    messages,
    at: Date.now(),
  };
}

/** How long the page can be out of sight before it looks for new visitors again. */
const STALE = 60_000;

export function StoreProvider({ children, waiting }: { children: ReactNode; waiting: ReactNode }) {
  const [data, setData] = useState<Data | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const reload = useCallback(
    () =>
      loadAll().then(
        (loaded) => {
          setData(loaded);
          setProblem(null);
        },
        (error) => setProblem(messageOf(error)),
      ),
    [],
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  // Coming back to this tab shows who has written in the meantime.
  const at = data?.at;
  useEffect(() => {
    if (at === undefined) return;
    const look = () => {
      if (document.hidden || Date.now() - at < STALE) return;
      Promise.all([readMessages(), readAll<Row>("questions", "id"), readAll<Row>("guests", "id"), stillIn()]).then(
        ([messages, questions, guests, here]) => here && setData((now) => now && { ...now, messages, rows: { ...now.rows, questions, guests }, at: Date.now() }),
        () => {},
      );
    };
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [at]);

  const store = useMemo<Store | null>(() => {
    if (!data) return null;
    const put = (name: CollectionName, change: (rows: Row[]) => Row[]) =>
      setData((now) => now && { ...now, rows: { ...now.rows, [name]: change(now.rows[name]) } });
    const putMessages = (change: (messages: Message[]) => Message[]) => setData((now) => now && { ...now, messages: change(now.messages) });

    return {
      ...data,
      reload,

      async save(name, { updated_at, ...values }) {
        const table = db().from(name);
        const [row] = await change<Row>(
          updated_at === undefined
            ? table.insert(values).select()
            : table.update(values).eq("id", values.id).eq("updated_at", updated_at).select(),
        );
        if (!row) throw changedElsewhere();
        put(name, (rows) => (rows.some((r) => r.id === row.id) ? rows.map((r) => (r.id === row.id ? row : r)) : [...rows, row]));
        return row;
      },

      async remove(name, id) {
        await change(db().from(name).delete().eq("id", id).select("id"));
        put(name, (rows) => rows.filter((row) => row.id !== id));
      },

      async reorder(name, ids) {
        await ask(db().rpc("reorder", { kind: name, ids }));
        // The new places changed each row's stamp, and saving one later has to match it.
        const fresh = await readAll<Row>(name, "id");
        if (fresh.length || (await stillIn())) put(name, () => fresh);
      },

      async saveSettings(key, value, updatedAt) {
        const [row] = await change<SettingsRow>(db().from("settings").update({ value }).eq("key", key).eq("updated_at", updatedAt).select());
        if (!row) throw changedElsewhere();
        setData((now) => now && { ...now, settings: { ...now.settings, [key]: row } });
        return row;
      },

      async markRead(id, read) {
        await ask(db().from("messages").update({ read }).eq("id", id).select("id"));
        putMessages((messages) => messages.map((message) => (message.id === id ? { ...message, read } : message)));
      },

      async removeMessage(id) {
        await change(db().from("messages").delete().eq("id", id).select("id"));
        putMessages((messages) => messages.filter((message) => message.id !== id));
      },
    };
  }, [data, reload]);

  if (problem && !store) {
    return (
      <div role="alert" className={styles.waiting}>
        <p>{problem}</p>
        <p>
          <button type="button" className="button" onClick={() => void reload()}>
            Try again
          </button>
        </p>
      </div>
    );
  }
  return store ? <StoreContext value={store}>{children}</StoreContext> : waiting;
}
