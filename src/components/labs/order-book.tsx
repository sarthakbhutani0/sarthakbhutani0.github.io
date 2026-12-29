"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Pause, Play, X } from "@/components/icons";
import { LESS_MOTION, useMedia } from "@/components/use-media";
import type { Side } from "@/labs/order-book/engine";
import { Market, priceTag, type Row, type View, type Waiting } from "@/labs/order-book/market";
import styles from "./order-book.module.css";

const SIZES = [1, 5, 10];

/** The queues inside a stock exchange, with a small market running through them. */
export function OrderBookLab() {
  const [market] = useState(() => new Market());
  const view = useSyncExternalStore(market.subscribe, market.view, market.view);
  const [size, setSize] = useState(5);
  const calm = useMedia(LESS_MOTION);
  // Nobody has said yet: it runs, unless the visitor prefers things to hold still.
  const [chosen, setChosen] = useState<boolean | null>(null);
  const running = chosen ?? calm === false;
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!running) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const seen = new IntersectionObserver(([entry]) => {
      clearInterval(timer);
      if (entry!.isIntersecting) timer = setInterval(() => !document.hidden && market.step(), 440);
    });
    seen.observe(box.current!);
    return () => {
      seen.disconnect();
      clearInterval(timer);
    };
  }, [running, market]);

  return (
    <div className={styles.lab} ref={box}>
      <div className={styles.book} role="group" aria-label="The order book">
        <div className={styles.heads} aria-hidden="true">
          <span>Want to buy</span>
          <span>Price</span>
          <span>Want to sell</span>
        </div>
        {view.rows.map((row) => (
          <Level key={row.price} row={row} best={row.price === view.bid || row.price === view.ask} size={size} onPlace={(side) => market.place(side, row.price, size)} />
        ))}
      </div>

      <div className={styles.desk}>
        <fieldset className={styles.sizes}>
          <legend>Shares</legend>
          {SIZES.map((option) => (
            <label key={option}>
              <input type="radio" name="size" checked={size === option} onChange={() => setSize(option)} />
              <span>{option}</span>
            </label>
          ))}
        </fieldset>
        <div className={styles.now}>
          <button type="button" data-side="buy" onClick={() => market.take("buy", size)}>
            Buy now
          </button>
          <button type="button" data-side="sell" onClick={() => market.take("sell", size)}>
            Sell now
          </button>
        </div>
        <Purse view={view} onCancel={(id) => market.cancel(id)} />
        <button type="button" className={styles.run} onClick={() => setChosen(!running)}>
          {running ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
          {running ? "Hold the market" : "Let the market run"}
        </button>
        <Deals view={view} />
      </div>
    </div>
  );
}

const sharesIn = (waiting: Waiting[]) => waiting.reduce((sum, order) => sum + order.size, 0);

function Level({ row, best, size, onPlace }: { row: Row; best: boolean; size: number; onPlace: (side: Side) => void }) {
  const price = priceTag(row.price);
  /** The number on the row is part of what a screen reader says. */
  const queue = (side: Side, waiting: Waiting[]) => {
    const total = sharesIn(waiting);
    return `Queue to ${side} ${size} at ${price}${total > 0 ? `, ${total} waiting` : ""}`;
  };
  return (
    <div className={styles.level} data-best={best || undefined}>
      <button type="button" data-side="buy" onClick={() => onPlace("buy")} aria-label={queue("buy", row.buys)}>
        <Queue size={size} waiting={row.buys} />
      </button>
      <b>{price}</b>
      <button type="button" data-side="sell" onClick={() => onPlace("sell")} aria-label={queue("sell", row.sells)}>
        <Queue size={size} waiting={row.sells} />
      </button>
    </div>
  );
}

/** First in line is next to the price. When an order goes, everything behind it moves up. The taller, the more shares. */
function Queue({ size, waiting }: { size: number; waiting: Waiting[] }) {
  const total = sharesIn(waiting);
  return (
    <>
      {waiting.slice(0, 14).map((order, i) => (
        <i key={order.id} className={styles.waiting} data-own={order.own || undefined} style={{ "--place": i, "--size": order.size } as CSSProperties} />
      ))}
      <i className={styles.ghost} style={{ "--place": Math.min(waiting.length, 14), "--size": size } as CSSProperties} />
      {total > 0 && <span className={styles.total}>{total}</span>}
    </>
  );
}

const NTH = ["next", "second", "third", "fourth", "fifth", "sixth"];
const cents = (amount: number) => `$${(Math.abs(amount) / 100).toFixed(2)}`;

/** What the visitor has going on: orders in a queue, shares in hand. */
function Purse({ view: { own, shares, profit }, onCancel }: { view: View; onCancel: (id: number) => void }) {
  return (
    <div className={styles.purse}>
      {own.length === 0 && shares === 0 && profit === 0 && (
        <p>
          Pick a row to stand in line at that price. Your order is the white one. Or buy now, and pay for not waiting.
        </p>
      )}
      {(shares !== 0 || profit !== 0) && (
        <p role="status">
          {shares > 0 && `You hold ${shares} ${shares === 1 ? "share" : "shares"}. Sell now and you're `}
          {shares < 0 && `You sold ${-shares} you don't have yet. Buy them back now and you're `}
          {shares === 0 && "You're out, and "}
          <strong>{profit === 0 ? "even" : `${profit > 0 ? "up" : "down"} ${cents(profit)}`}</strong>.
        </p>
      )}
      <ul>
        {own.map((order) => (
          <li key={order.id}>
            <span>
              {order.side === "buy" ? "Buying" : "Selling"} {order.size} at {priceTag(order.price)}. {order.ahead < NTH.length ? `You're ${NTH[order.ahead]} in line.` : `${order.ahead} orders go first.`}
            </span>
            <button type="button" onClick={() => onCancel(order.id)} aria-label={`Leave the line at ${priceTag(order.price)}`}>
              <X size={17} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Deals({ view: { deals } }: { view: View }) {
  return (
    <div className={styles.deals}>
      <h2>Last trades</h2>
      {deals.length === 0 ? (
        <p>None yet.</p>
      ) : (
        <ol>
          {deals.map((deal) => (
            <li key={deal.id} data-own={deal.own || undefined}>
              <span>{priceTag(deal.price)}</span>
              <span>{deal.size}</span>
              <span>{deal.own && `you ${deal.own}`}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
