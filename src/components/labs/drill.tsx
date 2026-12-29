"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { useContent } from "@/components/content-provider";
import { useLatest, type Dated } from "@/components/entries/use-latest";
import { ArrowRight, Lightbulb, MessageCircle, RotateCcw } from "@/components/icons";
import { comparison, FIXED, play, suggestions, type Suggestion } from "@/labs/on-call/engine";
import { finishDrill, hasDatabase } from "@/lib/api";
import type { Drill, DrillScript } from "@/lib/content/schema";
import { clock } from "@/lib/dates";
import { markDone, useDone } from "./done";
import styles from "./drill.module.css";
import { Graph } from "./graph";
import { Pager, readPager, type PagerState } from "./pager";

/** The two long parts of a drill: how the pretend machine behaves, and what was going on. */
export interface DrillText {
  script: DrillScript;
  lesson: string;
}

const readDrill = async (source: string): Promise<DrillText> => {
  const { script, lesson } = JSON.parse(source) as DrillText;
  const { renderMarkdown } = await import("@/lib/markdown");
  return { script, lesson: renderMarkdown(lesson).html };
};

export const DIFFICULTY = ["", "Gentle", "Tricky", "Nasty"] as const;

/** One broken system to fix, wherever it's shown. */
export function DrillGame({ drill, built, heading: Heading = "h2" }: { drill: Drill; built: Dated<DrillText> | null; heading?: "h1" | "h2" | "h3" }) {
  const text = useLatest("drills", drill.slug, drill.updated_at, built, readDrill);
  const [round, setRound] = useState(0);
  return (
    <Game key={`${round}${text?.updatedAt}`} drill={drill} text={text} again={() => setRound(round + 1)}>
      <Heading className={styles.title}>{drill.title}</Heading>
    </Game>
  );
}

/** The same machine with nothing recorded, for trying out a drill while it's being written. */
export function DrillTrial({ drill, text }: { drill: Drill; text: DrillText }) {
  const [round, setRound] = useState(0);
  return (
    <Game key={round} drill={drill} text={text} again={() => setRound(round + 1)} trial>
      <h3 className={styles.title}>{drill.title}</h3>
    </Game>
  );
}

interface Line {
  typed?: string;
  output?: string;
  aside?: string;
}

function Game({ drill, text, again, trial, children }: { drill: Drill; text: DrillText | null; again: () => void; trial?: boolean; children: ReactNode }) {
  const [state, setState] = useState<PagerState>("ringing");
  const [flags, setFlags] = useState<ReadonlySet<string>>(new Set());
  const [lines, setLines] = useState<Line[]>([]);
  const [count, setCount] = useState(0);
  const [hints, setHints] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const startedAt = useRef(0);
  const script = text?.script;

  useEffect(() => {
    if (state !== "working") return;
    const timer = setInterval(() => setSeconds(Math.floor((performance.now() - startedAt.current) / 1000)), 250);
    return () => clearInterval(timer);
  }, [state]);

  const start = () => {
    startedAt.current = performance.now();
    setState("working");
  };

  const run = useCallback(
    (typed: string) => {
      if (!script) return;
      const { reply, flags: next } = play(script, flags, typed);
      setLines((now) => (reply.clear ? [] : [...now, { typed, output: reply.output, aside: reply.aside }]));
      setFlags(next);
      const commands = count + (reply.counts ? 1 : 0);
      setCount(commands);
      if (state === "working" && next.has(FIXED)) {
        const total = Math.max(1, Math.round((performance.now() - startedAt.current) / 1000));
        setSeconds(total);
        setState("fixed");
        if (!trial) markDone(drill.slug, total);
      }
    },
    [script, flags, count, state, drill.slug, trial],
  );

  const hint = script?.hints[hints];
  return (
    <div className={styles.game}>
      <div className={styles.page}>
        {children}
        <p className={styles.summary}>{drill.summary}</p>
        <Pager message={drill.pager} metric={script?.metric ?? ""} state={state} seconds={seconds} commands={count}>
          {state === "ringing" && (
            <button type="button" className={styles.answer} onClick={start} disabled={!script}>
              I&apos;m on it
            </button>
          )}
          {state === "fixed" && (
            <button type="button" className={styles.answer} onClick={again}>
              <RotateCcw size={17} aria-hidden="true" />
              Break it again
            </button>
          )}
        </Pager>
      </div>
      <Terminal prompt={script?.prompt ?? "$"} lines={lines} open={state !== "ringing"} onRun={run} before={<Graph metric={script?.metric ?? ""} time={readPager(drill.pager).time} />}>
        {script && state === "working" && (
          <Buttons offers={suggestions(script, flags)} onRun={run}>
            {hint && (
              <button
                type="button"
                className={styles.hint}
                onClick={() => {
                  setLines((now) => [...now, { aside: hint }]);
                  setHints(hints + 1);
                }}
              >
                <Lightbulb size={17} aria-hidden="true" />
                {hints === 0 ? "Give me a hint" : "Another hint"}
              </button>
            )}
          </Buttons>
        )}
      </Terminal>
      {text && state === "fixed" && !trial && <Outcome drill={drill} lesson={text.lesson} seconds={seconds} commands={count} />}
      {text && state === "fixed" && trial && (
        <div className={styles.outcome}>
          <div className={`prose ${styles.lesson}`} dangerouslySetInnerHTML={{ __html: text.lesson }} />
        </div>
      )}
    </div>
  );
}

/** Wide output scrolls sideways on a phone, and then the keyboard has to be able to get there too. */
const reachable = (output: HTMLPreElement | null) => {
  if (output && output.scrollWidth > output.clientWidth) output.tabIndex = 0;
};

function Terminal({ prompt, lines, open, onRun, before, children }: { prompt: string; lines: Line[]; open: boolean; onRun: (typed: string) => void; before: ReactNode; children: ReactNode }) {
  const [typed, setTyped] = useState("");
  const [back, setBack] = useState(0);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const history = lines.flatMap((line) => (line.typed ? [line.typed] : []));

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [lines]);
  useEffect(() => {
    // A touch screen would answer with a keyboard over half the page.
    if (open && matchMedia("(pointer: fine)").matches) input.current?.focus({ preventScroll: true });
  }, [open]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!typed.trim()) return;
    onRun(typed.trim());
    setTyped("");
    setBack(0);
  };
  const keys = (event: KeyboardEvent) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    const next = Math.min(history.length, Math.max(0, back + (event.key === "ArrowUp" ? 1 : -1)));
    event.preventDefault();
    setBack(next);
    setTyped(next ? history[history.length - next]! : "");
  };

  return (
    <div className={styles.terminal} data-open={open || undefined}>
      <div className={styles.log} ref={log} role="log" aria-label="What the machine answered" tabIndex={0}>
        {!open && (
          <div className={styles.before}>
            {before}
            <p>Everybody is asleep. The pager isn&apos;t.</p>
          </div>
        )}
        {open && <p className={styles.welcome}>A pretend machine with a real kind of failure. Type commands, or use the buttons. It knows help, too.</p>}
        {lines.map((line, i) => (
          <div key={i} className={styles.line}>
            {line.typed !== undefined && (
              <p className={styles.typed}>
                <span>{prompt}</span> {line.typed}
              </p>
            )}
            {line.output && <pre ref={reachable}>{line.output}</pre>}
            {line.aside && (
              <p className={styles.aside}>
                <MessageCircle size={17} aria-hidden="true" />
                <span>{line.aside}</span>
              </p>
            )}
          </div>
        ))}
      </div>
      {open && (
        <form className={styles.input} onSubmit={submit}>
          <span aria-hidden="true">{prompt}</span>
          <input
            ref={input}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={keys}
            aria-label="Type a command"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
          />
        </form>
      )}
      {children}
    </div>
  );
}

function Buttons({ offers, onRun, children }: { offers: Suggestion[]; onRun: (typed: string) => void; children: ReactNode }) {
  return (
    <div className={styles.buttons}>
      {offers.map((offer) => (
        <button key={offer.command} type="button" onClick={() => onRun(offer.command)}>
          {offer.label}
          <code>{offer.command}</code>
        </button>
      ))}
      {children}
    </div>
  );
}

function Outcome({ drill, lesson, seconds, commands }: { drill: Drill; lesson: string; seconds: number; commands: number }) {
  const { drills } = useContent();
  const done = useDone();
  const [before, setBefore] = useState<{ others: number; slower: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const place = drills.findIndex((item) => item.slug === drill.slug);
  const next = [...drills.slice(place + 1), ...drills.slice(0, Math.max(place, 0))].find((item) => !(item.slug in done));

  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    if (hasDatabase) finishDrill(drill.slug, seconds, commands).then(setBefore, () => {});
    // The place to type is gone, so the keyboard goes on from here.
    box.current?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [drill.slug, seconds, commands]);

  return (
    <div className={styles.outcome} ref={box} tabIndex={-1}>
      {/* One after the other, everything comes back. */}
      <div className={styles.lights} aria-hidden="true">
        {Array.from({ length: 24 }, (_, i) => (
          <i key={i} style={{ "--n": i } as CSSProperties} />
        ))}
      </div>
      <p className={styles.score} role="status">
        <strong>Fixed in {clock(seconds)}.</strong> {commands} {commands === 1 ? "command" : "commands"}.{" "}
        {before && comparison(before.others, before.slower)}
      </p>
      <div className={`prose ${styles.lesson}`} dangerouslySetInnerHTML={{ __html: lesson }} />
      <p className={styles.next}>
        {next ? (
          <Link href={`/labs/on-call/${next.slug}/`} className="button">
            Next: {next.title}
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        ) : (
          <span>That was all of them. You can have the pager permanently, if you like.</span>
        )}
      </p>
    </div>
  );
}
