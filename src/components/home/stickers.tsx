"use client";

import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { AREA_COLOURS, type Area } from "@/lib/areas";
import type { Standing } from "./certificates";
import styles from "./stickers.module.css";

interface Cert {
  id: string;
  name: string;
  area: Area;
  standing: Standing;
}

/** Cut-out shapes on a 200 by 200 sheet. Own drawings: nobody's official badge. */
const SHAPES: Record<Area, string> = {
  infrastructure: "M100 8 180 54V146L100 192 20 146V54z",
  security: "M100 8 184 36V104C184 152 144 180 100 194 56 180 16 152 16 104V36z",
  ai: "M100 6 124 28 156 20 164 52 194 64 182 96 198 124 170 142 166 174 134 172 112 196 86 176 54 186 44 154 12 146 20 114 2 86 28 68 28 36 60 34z",
  networking: "M36 30H164A28 28 0 0 1 192 58V142A28 28 0 0 1 164 170H36A28 28 0 0 1 8 142V58A28 28 0 0 1 36 30z",
  "low-latency": "M100 8 192 170H8z",
  observability: "M100 8A92 92 0 1 1 99.9 8z",
};

/** On the light ones the letters are dark. */
const LIGHT = new Set<Area>(["low-latency", "networking", "observability"]);

/** Where each sticker starts, in hundredths of the lid. Messy on purpose, and the same every time. */
const COLUMNS = 4;
function spot(index: number, count: number): { x: number; y: number; turn: number } {
  const rows = Math.ceil(count / COLUMNS);
  const row = Math.floor(index / COLUMNS);
  const column = index % COLUMNS;
  const wobble = (n: number) => (((index + 1) * n) % 11) / 11 - 0.5;
  const inRow = row === rows - 1 ? count - row * COLUMNS : COLUMNS;
  const across = inRow === COLUMNS ? column * 25 : (column + (COLUMNS - inRow) / 2) * 25;
  return { x: 2.2 + across * 0.955 + wobble(7) * 3.6, y: 3 + (row * 94) / rows + wobble(5) * 3, turn: wobble(3) * 24 };
}

/** The lid of a laptop that has been to a few exams. Everything on it can be moved. */
export function Lid({ certs }: { certs: Cert[] }) {
  const [top, setTop] = useState<string[]>([]);
  const lift = (id: string) => setTop((now) => [...now.filter((other) => other !== id), id]);
  const all: { id: string; node: ReactNode }[] = certs.map((cert) => ({ id: cert.id, node: <CertSticker cert={cert} /> }));
  // The tape goes in the middle of the pile, not at its end.
  all.splice(Math.min(5, all.length), 0, { id: "dns", node: <span className={styles.tape}>It&apos;s always DNS</span> });

  return (
    <div className={styles.lid} style={{ "--rows": Math.ceil(all.length / COLUMNS) } as CSSProperties} aria-hidden="true">
      {all.map(({ id, node }, i) => (
        <Sticker key={id} {...spot(i, all.length)} level={top.indexOf(id) + 1} lift={() => lift(id)}>
          {node}
        </Sticker>
      ))}
    </div>
  );
}

function Sticker({ x, y, turn, level, lift, children }: { x: number; y: number; turn: number; level: number; lift: () => void; children: ReactNode }) {
  const [moved, setMoved] = useState({ x: 0, y: 0 });
  const [held, setHeld] = useState(false);
  const grab = useRef<{ x: number; y: number; bounds: { left: number; right: number; top: number; bottom: number } } | null>(null);

  const down = (event: PointerEvent<HTMLDivElement>) => {
    lift();
    // A finger is probably scrolling. It can press a sticker, but not run off with it.
    if (event.pointerType === "touch") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const own = event.currentTarget.getBoundingClientRect();
    const lid = event.currentTarget.parentElement!.getBoundingClientRect();
    grab.current = {
      x: event.clientX - moved.x, y: event.clientY - moved.y,
      bounds: { left: moved.x + lid.left - own.left, right: moved.x + lid.right - own.right, top: moved.y + lid.top - own.top, bottom: moved.y + lid.bottom - own.bottom },
    };
    setHeld(true);
  };
  const move = (event: PointerEvent) => {
    if (!grab.current) return;
    const { bounds } = grab.current;
    setMoved({
      x: Math.min(bounds.right, Math.max(bounds.left, event.clientX - grab.current.x)),
      y: Math.min(bounds.bottom, Math.max(bounds.top, event.clientY - grab.current.y)),
    });
  };
  const up = () => {
    grab.current = null;
    setHeld(false);
  };

  return (
    <div
      className={styles.sticker}
      data-held={held || undefined}
      style={{ left: `${x}%`, top: `${y}%`, zIndex: level, translate: `${moved.x}px ${moved.y}px`, "--turn": `${turn.toFixed(1)}deg` } as CSSProperties}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      {children}
    </div>
  );
}

function CertSticker({ cert }: { cert: Cert }) {
  const lines = cert.name.split(/[\s-]+/).reduce<string[]>((rows, word) => {
    const last = rows.at(-1);
    return last && `${last} ${word}`.length <= 6 ? [...rows.slice(0, -1), `${last} ${word}`] : [...rows, word];
  }, []);
  const longest = Math.max(...lines.map((line) => line.length));
  const size = Math.min(58, 200 / longest, 104 / lines.length);
  const studying = cert.standing === "studying";
  const expired = cert.standing === "expired";
  const face = studying ? "#ffffff" : expired ? "#a4adbe" : AREA_COLOURS[cert.area];
  return (
    <svg viewBox="-10 -10 220 220" className={styles.cut} data-standing={cert.standing}>
      <path d={SHAPES[cert.area]} className={styles.edge} />
      <path d={SHAPES[cert.area]} fill={face} className={styles.face} />
      <text textAnchor="middle" fontSize={size} fill={studying || expired || LIGHT.has(cert.area) ? "#0d1320" : "#ffffff"}>
        {lines.map((line, i) => (
          <tspan key={line} x="100" y={(cert.area === "low-latency" ? 122 : 98) + (i - (lines.length - 1) / 2) * size * 0.95 + size * 0.34}>
            {line}
          </tspan>
        ))}
      </text>
      {studying && (
        <g transform="translate(142 134) rotate(8)">
          <rect width="46" height="46" rx="6" fill="#fff" stroke="#0d1320" strokeWidth="2.5" />
          <path d="M15 9h10v21h12v8H15z" fill="#d0111a" />
        </g>
      )}
    </svg>
  );
}
