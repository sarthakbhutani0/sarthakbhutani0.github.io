"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Play, RotateCcw } from "@/components/icons";
import type { Result } from "@/labs/order-book/race";
import styles from "./race.module.css";

type Results = Record<"fast" | "simple", Result>;

const big = new Intl.NumberFormat("en", { maximumSignificantDigits: 2 });
/** 24123456 becomes "24 million". */
const spoken = (rate: number) => (rate >= 1e6 ? `${big.format(rate / 1e6)} million` : big.format(rate));
const nano = (value: number) => (value < 10_000 ? `${big.format(value)} ns` : `${big.format(value / 1000)} µs`);

/** Both versions of the order book, handling the same kind of orders on the visitor's own processor. */
export function Race() {
  const [state, setState] = useState<"ready" | "running" | "failed">("ready");
  const [results, setResults] = useState<Results | null>(null);
  const worker = useRef<Worker | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);

  const start = () => {
    worker.current?.terminate();
    setState("running");
    const runner = new Worker(new URL("../../labs/order-book/race-worker.ts", import.meta.url), { type: "module" });
    worker.current = runner;
    runner.onmessage = ({ data }: MessageEvent<Results>) => {
      setResults(data);
      setState("ready");
      runner.terminate();
    };
    runner.onerror = () => setState("failed");
  };

  const times = results ? results.fast.rate / results.simple.rate : 0;
  return (
    <div className={`night ${styles.race}`}>
      <Lane name="The fast one" color="#2bb8a3" result={results?.fast} lap={results && 9 / times} running={state === "running"} />
      <Lane name="The simple one" color="#f08a3c" result={results?.simple} lap={results && 9} running={state === "running"} />
      <div className={styles.foot}>
        <button type="button" className="button" onClick={start} disabled={state === "running"}>
          {results ? <RotateCcw size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
          {state === "running" ? "Running" : results ? "Race again" : "Start the race"}
        </button>
        <p role="status">
          {state === "failed" && "Your browser wouldn't run it. A newer one should."}
          {results && state === "ready" && (
            <>
              <strong>{Math.round(times)} times faster</strong>, for the same answers.
            </>
          )}
        </p>
      </div>
    </div>
  );
}

function Lane({ name, color, result, lap, running }: { name: string; color: string; result?: Result; lap: number | null; running: boolean }) {
  return (
    <div className={styles.lane}>
      <h3>{name}</h3>
      <div className={styles.track} style={lap === null ? undefined : ({ "--lap": `${Math.max(lap, 0.05)}s` } as CSSProperties)} data-moving={(lap !== null && !running) || undefined} aria-hidden="true">
        <span style={{ "--tint": color } as CSSProperties} />
      </div>
      <dl>
        <div>
          <dt>Orders a second</dt>
          <dd>{result ? spoken(result.rate) : "?"}</dd>
        </div>
        <div>
          <dt>Time for one order</dt>
          <dd>{result ? nano(result.middle) : "?"}</dd>
        </div>
        <div>
          <dt>In its slowest moments</dt>
          <dd>{result ? nano(result.slow) : "?"}</dd>
        </div>
      </dl>
    </div>
  );
}
