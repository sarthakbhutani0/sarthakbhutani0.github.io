import styles from "./graph.module.css";

const POINTS = 96;
/** From here on it isn't fine any more. */
const TROUBLE = 80;
const [WIDTH, HEIGHT] = [800, 300];

/** Repeatable noise that is different for every name. */
function noise(name: string) {
  let seed = [...name].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7);
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

/** "02:47" an hour or half an hour earlier. */
function earlier(time: string, minutes: number): string {
  const [hours = 0, rest = 0] = time.split(":").map(Number);
  const then = (hours * 60 + rest - minutes + 1440) % 1440;
  return `${String(Math.floor(then / 60)).padStart(2, "0")}:${String(then % 60).padStart(2, "0")}`;
}

/** What the monitoring shows while the pager rings: quiet for most of an hour, and then not. */
export function Graph({ metric, time }: { metric: string; time: string }) {
  const random = noise(metric);
  const points = Array.from({ length: POINTS }, (_, i) => {
    const level = i < TROUBLE ? 0.05 + random() * 0.045 : Math.min(1, (i - TROUBLE + 1) / 3) * (0.72 + random() * 0.2);
    return [(i / (POINTS - 1)) * WIDTH, HEIGHT - level * HEIGHT] as const;
  });
  const line = (from: number, to: number) => points.slice(from, to).map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  const area = (from: number, to: number) => `${line(from, to)}L${points[to - 1]![0].toFixed(1)} ${HEIGHT}L${points[from]![0].toFixed(1)} ${HEIGHT}Z`;
  const last = points.at(-1)!;

  return (
    <div className={styles.graph} aria-hidden="true">
      <p className={styles.head}>
        <b>{metric}</b>
        <span>
          <i /> Firing
        </span>
      </p>
      <div className={styles.plot}>
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none">
          {[0.25, 0.5, 0.75].map((share) => (
            <line key={share} x1="0" x2={WIDTH} y1={HEIGHT * share} y2={HEIGHT * share} />
          ))}
          <path d={area(0, TROUBLE)} className={styles.calmArea} />
          <path d={area(TROUBLE - 1, POINTS)} className={styles.troubleArea} />
          <path d={line(0, TROUBLE)} className={styles.calm} />
          <path d={line(TROUBLE - 1, POINTS)} className={styles.trouble} />
        </svg>
        <i className={styles.now} style={{ top: `${(last[1] / HEIGHT) * 100}%` }} />
      </div>
      {time && (
        <p className={styles.times}>
          <span>{earlier(time, 60)}</span>
          <span>{earlier(time, 30)}</span>
          <span>{time}</span>
        </p>
      )}
    </div>
  );
}
