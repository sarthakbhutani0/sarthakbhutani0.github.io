"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { useContent } from "@/components/content-provider";
import { ArrowRight } from "@/components/icons";
import { Pattern } from "@/components/pattern/pattern";
import { LABS } from "@/lib/labs";
import { useDone } from "./done";
import styles from "./lab-cards.module.css";

/** A way into each lab, with a small picture of what's inside. */
export function LabCards({ level = "h3" }: { level?: "h2" | "h3" }) {
  const { drills } = useContent();
  const done = useDone();
  const fixed = drills.filter((drill) => drill.slug in done).length;

  return (
    <ul className={styles.cards}>
      {drills.length > 0 && (
        <Card href="/labs/on-call/" level={level} title="On call" picture={<Pagers />}>
          {fixed > 0 ? `${fixed} of ${drills.length} fixed. The rest are still ringing.` : `${drills.length} things that break in real life. A pager, a terminal, and you.`}
        </Card>
      )}
      {LABS.map(({ slug, title, area, intro }) => (
        <Card key={slug} href={`/labs/${slug}/`} level={level} title={title} picture={PICTURES[slug] ?? <Pattern name={slug} area={area} rows={4} className={styles.pattern} />}>
          {intro}
        </Card>
      ))}
    </ul>
  );
}

function Card({ href, level: Heading, title, picture, children }: { href: string; level: "h2" | "h3"; title: string; picture: ReactNode; children: ReactNode }) {
  return (
    <li>
      <Link href={href} className={styles.card}>
        <div className={styles.picture} aria-hidden="true">
          {picture}
        </div>
        <Heading>
          {title}
          <ArrowRight size={21} aria-hidden="true" />
        </Heading>
        <p>{children}</p>
      </Link>
    </li>
  );
}

const Pagers = () => (
  <div className={styles.pagers}>
    {["02:47", "11:20", "00:03"].map((time) => (
      <span key={time}>
        <i />
        <b>{time}</b>
      </span>
    ))}
  </div>
);

/** An order book: buyers on the left, sellers on the right, each order a block in the queue. */
const Queue = () => (
  <div className={styles.queue}>
    {[
      { price: "100.03", buys: [], sells: [3, 2, 4, 1] },
      { price: "100.02", buys: [], sells: [2, 3] },
      { price: "100.01", buys: [2, 1, 3], sells: [] },
      { price: "100.00", buys: [1, 3, 2, 2, 3], sells: [] },
    ].map(({ price, buys, sells }) => (
      <div key={price}>
        <Orders side="buy" sizes={buys} />
        <b>{price}</b>
        <Orders side="sell" sizes={sells} />
      </div>
    ))}
  </div>
);

const Orders = ({ side, sizes }: { side: "buy" | "sell"; sizes: number[] }) => (
  <span data-side={side}>
    {sizes.map((size, i) => (
      <i key={i} style={{ width: `${size * 8}px` } as CSSProperties} />
    ))}
  </span>
);

/** The memory of a graphics card: one large block for the model, small ones for the people, and one too many. */
const Memory = () => (
  <div className={styles.memory}>
    <b>8B</b>
    <span>
      {Array.from({ length: 13 }, (_, i) => (
        <i key={i} />
      ))}
    </span>
  </div>
);

/** A lab without one of these gets a pattern in the colour of its area. */
const PICTURES: Record<string, ReactNode> = { "order-book": <Queue />, "will-it-fit": <Memory /> };
