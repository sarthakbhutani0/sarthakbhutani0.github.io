"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Bell, CircleHelp, MessageCircle } from "@/components/icons";
import { DATABASE_KEY, DATABASE_URL } from "@/lib/api";
import type { Settings } from "@/lib/content/schema";
import { today } from "@/lib/dates";
import styles from "./admin.module.css";
import { findingsIn } from "./checks";
import { db } from "./db";
import { peopleWaiting, type Waiting } from "./people";
import { SiteState } from "./publishing";
import { JotDown } from "./screens";
import { Screen } from "./screen";
import { useStore, type Store } from "./store";
import { ago } from "./text";
import { ViewsLately } from "./visitors";

/** Two things about the Supabase project that are worth fixing, checked each time. */
function useSafety() {
  const [state, setState] = useState({ open: false, single: false });
  useEffect(() => {
    void Promise.all([
      fetch(`${DATABASE_URL}/auth/v1/settings`, { headers: { apikey: DATABASE_KEY } }).then((r) => r.json()),
      db().auth.mfa.listFactors(),
    ])
      .then(([auth, factors]) => setState({ open: auth.disable_signup === false, single: factors.data?.totp.length === 0 }))
      .catch(() => {});
  }, []);
  return state;
}

export const settingsOf = (store: Pick<Store, "settings">) => Object.fromEntries(Object.values(store.settings).map((row) => [row.key, row.value])) as unknown as Settings;

const headline = (people: Waiting[]) => (people.length === 0 ? "All quiet." : people.length === 1 ? "Somebody's waiting." : `${people.length} people are waiting.`);

export function Overview({ repository }: { repository: string }) {
  const store = useStore();
  const people = useMemo(() => peopleWaiting(store), [store]);

  return (
    <Screen title={headline(people)} art={people.length ? undefined : { name: "All quiet", area: "infrastructure" }} below={people.length > 0 && <Queue people={people} />}>
      <div className={styles.halves}>
        <JotDown />
        <SiteState repository={repository} />
      </div>
      <WorthDoing store={store} />
      <ViewsLately />
    </Screen>
  );
}

const MOST = 4;
const KINDS = { message: ["Message", MessageCircle], question: ["Question", CircleHelp], guest: ["Guest", Bell] } as const;

/** Whoever wrote in, longest wait first. */
function Queue({ people }: { people: Waiting[] }) {
  const more = people.length - MOST;
  return (
    <>
      <ul className={styles.queue}>
        {people.slice(0, MOST).map((person) => {
          const [kind, Icon] = KINDS[person.kind];
          return (
            <li key={person.id}>
              <a href={person.href}>
                <span className={styles.kind} data-kind={person.kind}>
                  <Icon size={17} aria-hidden="true" />
                  {kind}
                  <small>{ago(person.at)}</small>
                </span>
                <b>{person.name}</b>
                <span className={styles.words}>{person.text}</span>
              </a>
            </li>
          );
        })}
      </ul>
      {more > 0 && <p className={styles.more}>And {more} more.</p>}
    </>
  );
}

function WorthDoing({ store }: { store: Store }) {
  const { open, single } = useSafety();
  const findings = useMemo(() => findingsIn(store.rows, settingsOf(store), today()), [store]);
  const drafts = [...store.rows.posts.map((row) => ({ row, path: "posts" })), ...store.rows.pages.map((row) => ({ row, path: "pages" }))].filter(({ row }) => row.status === "draft");
  const few = drafts.length > MOST + 1 ? MOST : drafts.length;
  const things = [
    ...(single ? [{ id: "single", title: "Turn on two-step sign-in", text: "Then a stolen password isn't enough to change your site.", href: "#/settings/sign-in" }] : []),
    ...(open ? [{ id: "open", title: "Close sign-ups in Supabase", text: "Strangers can make accounts. They can't see or change anything with one, but nobody needs it. It's under Authentication, Sign In / Providers.", href: "" }] : []),
    ...findings,
    ...drafts.slice(0, few).map(({ row, path }) => ({ id: row.id, title: String(row.title) || "Untitled", text: `Draft ${path === "posts" ? "post" : "page"}, last touched ${ago(row.updated_at)}`, href: `#/${path}/${row.id}` })),
    ...(drafts.length > few ? [{ id: "drafts", title: `${drafts.length - few} more drafts`, text: "Read them, change what isn't you, and publish the ones you like.", href: "#/posts" }] : []),
  ];

  return (
    <section>
      <h2>Worth doing</h2>
      {things.length === 0 && <p>Nothing. Go outside.</p>}
      <ul className={styles.list}>
        {things.map((thing) => {
          const words = (
            <>
              <span>
                <strong>{thing.title}</strong>
                <span>{thing.text}</span>
              </span>
              {thing.href && <ArrowRight size={19} aria-hidden="true" />}
            </>
          );
          return <li key={thing.id}>{thing.href ? <a href={thing.href}>{words}</a> : <div>{words}</div>}</li>;
        })}
      </ul>
    </section>
  );
}
