"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Play, RotateCcw, Search, X } from "@/components/icons";
import { useSearch } from "@/components/search/search";
import { AREA_COLOURS } from "@/lib/areas";
import { draw } from "./draw";
import { CatchGame, LIVES } from "./game";
import styles from "./lost.module.css";

const BEST = "most-caught";
const readBest = () => {
  try {
    return Number(localStorage.getItem(BEST)) || 0;
  } catch {
    return 0;
  }
};

/** Below this many, this is what gets said about it. */
const VERDICTS: [below: number, words: string][] = [
  [1, "They'll be fine. Things restart by themselves these days, that's the whole idea."],
  [5, "Everybody has a first night on call."],
  [12, "Not bad. You can have the pager on weekends."],
  [30, "The cluster would like to keep you."],
  [60, "Somebody has done this before."],
  [Infinity, "That's a full rack and then some. When can you start?"],
];

/** What runs on nearly every server, and is missed the moment it doesn't. */
const NAMES = ["dns", "cron", "ntp", "ssh", "etcd", "redis", "nginx", "kafka", "vault", "loki", "argo", "helm"];

interface Result {
  score: number;
  best: number;
  record: boolean;
}

/** The 404 page. The zero is a power button, and there's something to do before you leave. */
export function Lost({ looking }: { looking?: boolean }) {
  const search = useSearch();
  const [playing, setPlaying] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const again = useRef<HTMLButtonElement>(null);

  const finish = useCallback((score: number) => {
    const best = readBest();
    try {
      if (score > best) localStorage.setItem(BEST, String(score));
    } catch {
      // No storage, no record.
    }
    setResult({ score, best: Math.max(best, score), record: score > best && best > 0 });
    setPlaying(false);
  }, []);
  const play = () => {
    setResult(null);
    setPlaying(true);
  };
  useEffect(() => {
    if (result) again.current?.focus();
  }, [result]);

  return (
    <div data-lost="" className={`night ${styles.lost}`} data-playing={playing || undefined} data-looking={looking || undefined}>
      <div className={styles.number} aria-hidden="true">
        4
        {/* Looks like a button, so it is one. The one with words on it does the same. */}
        <button type="button" tabIndex={-1} className={styles.zero} onClick={play} disabled={looking || playing}>
          <svg viewBox="0 0 100 100">
            <path d="M33 19.5a37 37 0 1 0 34 0" />
            <path d="M50 8v36" />
          </svg>
        </button>
        4
      </div>
      {playing ? (
        <Catch onOver={finish} onQuit={() => setPlaying(false)} />
      ) : (
        <div className={`wrap ${styles.words}`}>
          {result ? (
            <div role="status">
              <h1>{result.score === 0 ? "You caught none of them." : `You caught ${result.score}.`}</h1>
              <p>{VERDICTS.find(([below]) => result.score < below)![1]}</p>
              {result.best > 0 && result.score > 0 && <p>{result.record ? "That's your best so far." : result.best > result.score ? `Your best is ${result.best}.` : null}</p>}
            </div>
          ) : (
            <div>
              <h1>{looking ? "One second, I'm looking." : "Nothing runs at this address."}</h1>
              <p>{looking ? "This page might be newer than the rest of the site." : "Maybe it moved, maybe the link has a typo. And a server just lost its power, so everything that ran on it is about to fall."}</p>
            </div>
          )}
          <p className={styles.buttons}>
            {!looking && (
              <button ref={again} type="button" className="button" onClick={play}>
                {result ? <RotateCcw size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
                {result ? "Again" : "Catch them"}
              </button>
            )}
            <Link href="/" className="button quiet">
              Go home
            </Link>
            <button type="button" className="button quiet" onClick={search}>
              <Search size={17} aria-hidden="true" />
              Search
            </button>
          </p>
        </div>
      )}
    </div>
  );
}

function Catch({ onOver, onQuit }: { onOver: (score: number) => void; onQuit: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [board, setBoard] = useState({ score: 0, lives: LIVES });

  useEffect(() => {
    const element = canvas.current!;
    const ctx = element.getContext("2d")!;
    const game = new CatchGame(Object.values(AREA_COLOURS), NAMES);
    const family = (name: string) => getComputedStyle(element).getPropertyValue(name).split(",")[0]!;
    const fonts = { mono: family("--font-mono"), text: family("--font-text") };
    const held = new Set<string>();

    const fit = () => {
      const { clientWidth, clientHeight } = element;
      const ratio = Math.min(devicePixelRatio, 2);
      element.width = clientWidth * ratio;
      element.height = clientHeight * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      game.resize(clientWidth, clientHeight);
    };
    fit();
    const sizes = new ResizeObserver(fit);
    sizes.observe(element);

    let frame = 0;
    let last = 0;
    let shown = "";
    const tick = (now: number) => {
      // A tab that was asleep doesn't get to catch up all at once.
      const dt = Math.min(0.034, (now - last) / 1000 || 0);
      last = now;
      const way = (held.has("ArrowRight") || held.has("d") ? 1 : 0) - (held.has("ArrowLeft") || held.has("a") ? 1 : 0);
      if (way) game.aim(game.target + way * game.width * 0.95 * dt);
      game.step(dt);
      draw(ctx, game, fonts);
      const board = `${game.score}/${game.lives}`;
      if (board !== shown) {
        shown = board;
        setBoard({ score: game.score, lives: game.lives });
      }
      if (game.over) onOver(game.score);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const point = (event: PointerEvent) => game.aim(event.clientX - element.getBoundingClientRect().left);
    const down = (event: KeyboardEvent) => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (key === "Escape") onQuit();
      if (!["ArrowLeft", "ArrowRight", "a", "d"].includes(key)) return;
      event.preventDefault();
      held.add(key);
    };
    const up = (event: KeyboardEvent) => held.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key);
    const rest = () => held.clear();
    window.addEventListener("pointermove", point);
    window.addEventListener("pointerdown", point);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", rest);
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      window.removeEventListener("pointermove", point);
      window.removeEventListener("pointerdown", point);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", rest);
    };
  }, [onOver, onQuit]);

  return (
    <>
      <canvas ref={canvas} className={styles.canvas} role="img" aria-label="Modules falling from the top of the page. Move the server left and right to catch them." />
      <div className={styles.board}>
        <p>
          <b>{board.score}</b> caught
        </p>
        <p>
          <span className="visually-hidden">{board.lives} more can fall</span>
          {Array.from({ length: LIVES }, (_, i) => (
            <i key={i} data-lost={i >= board.lives || undefined} />
          ))}
        </p>
        <button type="button" onClick={onQuit} aria-label="Stop playing">
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <p className={styles.how}>Move with your mouse, your finger or the arrow keys. Don&apos;t catch the fork bomb.</p>
    </>
  );
}
