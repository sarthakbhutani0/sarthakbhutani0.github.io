"use client";

/** What people read, where they came from and how the drills are going. Numbers only, never who. */
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { DIFFICULTY } from "@/components/labs/drill";
import type { Settings } from "@/lib/content/schema";
import { addDays, clock, fullDate, shortDate, today } from "@/lib/dates";
import styles from "./admin.module.css";
import { ask, db, messageOf } from "./db";
import { Choices } from "./fields";
import { Said, Screen } from "./screen";
import { useStore } from "./store";
import { count, roundUp } from "./text";

interface Totals {
  days: Record<string, number>;
  pages: [string, number][];
  sources: [string, number][];
}

interface Column {
  from: string;
  to: string;
  views: number;
}

/** Runs once, and again when what it depends on changes. */
function useAnswer<T>(read: () => Promise<T>, about: unknown): { answer: T | null; problem: string } {
  const [state, setState] = useState<{ answer: T | null; problem: string }>({ answer: null, problem: "" });
  useEffect(() => {
    let current = true;
    read().then(
      (answer) => current && setState({ answer, problem: "" }),
      (error) => current && setState({ answer: null, problem: messageOf(error) }),
    );
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- "about" says when the question changes
  }, [about]);
  return state;
}

const useViews = (days: number) => useAnswer(() => ask<Totals>(db().rpc("view_totals", { since: addDays(today(), 1 - days) })), days);

/** One column a day, or one a week for a long stretch, because a year of days is thinner than a hair. */
function columnsOf(totals: Totals, days: number): Column[] {
  const wide = days > 100 ? 7 : 1;
  const last = today();
  return Array.from({ length: Math.ceil(days / wide) }, (_, i) => {
    const to = addDays(last, -(Math.ceil(days / wide) - 1 - i) * wide);
    const from = addDays(to, 1 - wide);
    let views = 0;
    for (let day = from; day <= to; day = addDays(day, 1)) views += totals.days[day] ?? 0;
    return { from, to, views };
  });
}

const seen = (columns: Column[]) => columns.reduce((sum, column) => sum + column.views, 0);

/** For the overview: the last thirty days and a way to the rest. */
export function ViewsLately() {
  const { answer } = useViews(30);
  if (!answer) return null;
  const columns = columnsOf(answer, 30);
  const total = seen(columns);
  return (
    <section>
      <div className={styles.cardHead}>
        <h2>Page views</h2>
        <a href="#/visitors">More about visitors</a>
      </div>
      <p className={styles.help}>{total === 0 ? "None in the last 30 days." : `${count(total, "view")} in the last 30 days`}</p>
      {total > 0 && <Chart columns={columns} />}
    </section>
  );
}

const PERIODS = { 30: "30 days", 90: "90 days", 365: "A year" };

export function VisitorsScreen() {
  const { settings, rows } = useStore();
  const [days, setDays] = useState(30);
  const { answer: totals, problem } = useViews(days);
  const columns = useMemo(() => (totals ? columnsOf(totals, days) : []), [totals, days]);
  const total = seen(columns);
  const site = settings.site.value as unknown as Settings["site"];

  return (
    <Screen title="Visitors" intro="Pages are counted, people aren't. There are no cookies and nothing about who they are." art={{ name: "Visitors", area: "networking" }}>
      <Choices name="days" value={String(days)} options={PERIODS} onChange={(next) => setDays(Number(next))} />
      {!site.count_views && <p>Counting is off. You can switch it on under Settings, Site.</p>}
      {problem && <Said note={{ text: problem, bad: true }} />}
      {totals && (
        <section>
          <h2 className={styles.number}>
            {total.toLocaleString("en-GB")} <small>{total === 1 ? "page view" : "page views"}</small>
          </h2>
          {total > 0 && <Chart columns={columns} />}
        </section>
      )}
      {totals && total > 0 && (
        <div className={styles.tables}>
          <Ranking title="What they read" what="Views" rows={totals.pages.map(([path, views]) => [path === "/" ? "Home page" : path, views])} />
          <Ranking title="Where they came from" what="Views" rows={totals.sources} />
        </div>
      )}
      <Helped titles={new Map(rows.posts.map((row) => [row.id, String(row.title)]))} />
      <Drills />
    </Screen>
  );
}

/** One series, so the heading names it and there's no legend. Point at a column for its number. */
function Chart({ columns }: { columns: Column[] }) {
  const [active, setActive] = useState<number | null>(null);
  const top = roundUp(Math.max(...columns.map((column) => column.views)));
  const shown = active === null ? undefined : columns[active];
  const name = ({ from, to }: Column) => (from === to ? fullDate(from) : `${shortDate(from).replace(/ \d{4}$/, "")} to ${shortDate(to)}`);
  const place = (index: number) => ({ "--at": `${((index + 0.5) / columns.length) * 100}%` }) as CSSProperties;
  // About five dates fit under the chart, counted back from today.
  const every = Math.ceil(columns.length / 5);

  return (
    <figure className={styles.chart}>
      <div className={styles.plot} onPointerLeave={() => setActive(null)}>
        {[top, top / 2, 0].map((tick) => (
          <div key={tick} className={styles.tick} style={{ bottom: `${(tick / top) * 100}%` }}>
            <span>{tick.toLocaleString("en-GB")}</span>
          </div>
        ))}
        <div className={styles.bars} aria-hidden="true">
          {columns.map((column, index) => (
            <div key={column.to} data-active={active === index || undefined} onPointerEnter={() => setActive(index)} onPointerDown={() => setActive(index)}>
              <span style={{ height: `${(column.views / top) * 100}%` }} />
            </div>
          ))}
        </div>
        {shown && (
          <div className={styles.tip} style={place(active!)}>
            <strong>{count(shown.views, "view")}</strong>
            {name(shown)}
          </div>
        )}
      </div>
      <div className={styles.axis} aria-hidden="true">
        {columns.map((column, index) =>
          (columns.length - 1 - index) % every === 0 ? (
            <span key={column.to} style={place(index)}>
              {shortDate(column.to).replace(/ \d{4}$/, "")}
            </span>
          ) : null,
        )}
      </div>
      <details className={styles.numbers}>
        <summary>Show the numbers</summary>
        <Ranking title={columns[0]?.from === columns[0]?.to ? "Day" : "Week"} what="Views" rows={[...columns].reverse().map((column) => [name(column), column.views])} />
      </details>
    </figure>
  );
}

function Ranking({ title, what, rows }: { title: string; what: string; rows: [string, number][] }) {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">{title}</th>
          <th scope="col">{what}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, value]) => (
          <tr key={name}>
            <td>{name}</td>
            <td>{value.toLocaleString("en-GB")}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Helped({ titles }: { titles: Map<string, string> }) {
  const { answer } = useAnswer(() => ask<{ post_id: string; times: number }[]>(db().from("thanks").select("post_id, times").order("times", { ascending: false }).limit(50)), "");
  const known = answer?.filter((row) => titles.has(row.post_id)) ?? [];
  if (known.length === 0) return null;
  return (
    <section>
      <h2>What helped</h2>
      <p className={styles.help}>How often somebody pressed “This helped” under a post.</p>
      <Ranking title="Post" what="Times" rows={known.map((row) => [titles.get(row.post_id)!, row.times])} />
    </section>
  );
}

function Drills() {
  const { rows } = useStore();
  const { answer } = useAnswer(() => ask<Record<string, { runs: number; seconds: number; commands: number }>>(db().rpc("drill_totals")), "");
  const played = rows.drills.filter((row) => answer?.[row.id]).sort((a, b) => answer![b.id]!.runs - answer![a.id]!.runs);
  if (played.length === 0) return null;
  return (
    <section>
      <h2>On call</h2>
      <p className={styles.help}>What it took somebody in the middle of the field to fix each one.</p>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Drill</th>
            <th scope="col">Fixed</th>
            <th scope="col">Time</th>
            <th scope="col">Commands</th>
          </tr>
        </thead>
        <tbody>
          {played.map((row) => (
            <tr key={row.id}>
              <td>
                <a href={`#/drills/${row.id}`}>{String(row.title)}</a> <small>{DIFFICULTY[Number(row.difficulty)]}</small>
              </td>
              <td>{answer![row.id]!.runs.toLocaleString("en-GB")}</td>
              <td>{clock(answer![row.id]!.seconds)}</td>
              <td>{answer![row.id]!.commands}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
