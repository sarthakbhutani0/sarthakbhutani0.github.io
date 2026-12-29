"use client";

import Link from "next/link";
import { useContent } from "@/components/content-provider";
import { Opening } from "@/components/entries/opening";
import styles from "./lab.module.css";
import { OrderBookLab } from "./order-book";
import { Race } from "./race";
import { WillItFit } from "./will-it-fit";

export function OrderBookPage() {
  const post = useContent().posts.find(({ slug }) => slug === "an-order-book-in-plain-words");
  return (
    <>
      <Opening
        title="Order book"
        summary="There's one of these inside every stock exchange. Buyers queue on the left, sellers on the right, and they meet in the middle. Pick a row and join in."
      />
      <div className={`night ${styles.room}`}>
        <div className="wrap">
          <OrderBookLab />
        </div>
      </div>
      <div className="wrap">
        <div className={styles.notes}>
          <section>
            <h2>First come, first served</h2>
            <p>At the same price, whoever queued first trades first. Turn up a millionth of a second later and you wait behind them. That&apos;s why trading firms spend so much money on being early.</p>
          </section>
          <section>
            <h2>The gap costs money</h2>
            <p>Buy now, then sell now. You&apos;re down, and nothing happened. That gap between the best buyer and the best seller is called the spread, and it goes to the people patient enough to wait in line.</p>
          </section>
          <section>
            <h2>Most of them change their mind</h2>
            <p>Watch the ones who leave without trading. On a real exchange that&apos;s most orders, so taking somebody out of the middle of a queue has to be as quick as adding them.</p>
          </section>
        </div>
      </div>
      <section className={`wrap ${styles.last}`}>
        <h2 className="heading">Two ways to build it</h2>
        <p className={styles.text}>
          The simple one keeps a sorted list, which is how most of us would write it first. The fast one asks for all its memory before it opens, and finds the next price with a single instruction instead of a search. Both run on your machine, not on mine.
        </p>
        <Race />
        <p className={styles.text}>
          This is JavaScript in a browser, so treat it as a toy with the right shape. Browsers blur their clocks on purpose, so it times batches of orders and not single ones. Real ones are written in C++ or built into a chip, and people time every order. I&apos;ve never worked at a trading firm. I built this to find out how they think{post ? <>, and <Link href={`/blog/${post.slug}/`}>wrote down what I learned</Link></> : null}.
        </p>
      </section>
    </>
  );
}

export function WillItFitPage() {
  return (
    <>
      <Opening title="Will it fit?" summary="A language model has to sit in the GPU's memory, all of it, all the time. Whatever is left over decides how many people can talk to it at once." />
      <div className={`night ${styles.room}`}>
        <div className="wrap">
          <WillItFit />
        </div>
      </div>
      <div className="wrap">
        <div className={`${styles.notes} ${styles.last}`}>
          <section>
            <h2>It&apos;s the worst case</h2>
            <p>The answer assumes everybody talks for as long as you set, all at the same moment. Good serving software only sets memory aside for words that exist, so short chats fit in much larger numbers.</p>
          </section>
          <section>
            <h2>Fitting isn&apos;t fast</h2>
            <p>For every single word the card has to read the whole model out of its memory. That&apos;s where the words per second come from, and why two cards with the same memory can feel very different.</p>
          </section>
          <section>
            <h2>Where the numbers come from</h2>
            <p>The models&apos; published config files and NVIDIA&apos;s data sheets. A token is about three quarters of an English word. Measure before you buy anything expensive.</p>
          </section>
        </div>
      </div>
    </>
  );
}
