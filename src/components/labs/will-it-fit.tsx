"use client";

import { useEffect, useRef, useState } from "react";
import { CARDS, cardsNeeded, kvBytesPerToken, MODELS, PRECISIONS, USABLE, verdict, type Setup } from "@/labs/will-it-fit/maths";
import styles from "./will-it-fit.module.css";

const COUNTS = [1, 2, 4, 8];
const gb = (value: number) => `${value >= 100 ? Math.round(value) : value.toFixed(value < 1 ? 2 : 1)} GB`;
const whole = new Intl.NumberFormat("en");

/** A language model has to sit in the GPU's memory. This draws how much room is left for people. */
export function WillItFit() {
  const [modelName, setModel] = useState("Llama 3.1 8B");
  const [cardName, setCard] = useState("RTX 4090");
  const [cards, setCards] = useState(1);
  const [bytes, setBytes] = useState(2);
  const [power, setPower] = useState(12);

  const model = MODELS.find(({ name }) => name === modelName)!;
  const card = CARDS.find(({ name }) => name === cardName)!;
  const longest = Math.log2(model.context);
  const tokens = 2 ** Math.min(power, longest);
  const setup: Setup = { model, card, cards, weightBytes: bytes, tokens };
  const result = verdict(setup);
  const needed = cardsNeeded(setup, COUNTS.at(-1));
  const words = Math.max(1, Math.round(result.ceiling * 0.75));

  return (
    <div className={styles.lab}>
      <div className={styles.controls}>
        <Choice legend="Model" options={MODELS.map(({ name }) => ({ value: name, label: name }))} value={modelName} onChange={setModel} />
        <Choice legend="GPU" options={CARDS.map(({ name, memory }) => ({ value: name, label: name, note: `${memory} GB` }))} value={cardName} onChange={setCard} />
        <Choice legend="How many of them" options={COUNTS.map((count) => ({ value: count, label: String(count) }))} value={cards} onChange={setCards} />
        <Choice legend="Numbers stored in" options={PRECISIONS.map(({ name, bytes: value, note }) => ({ value, label: name, note }))} value={bytes} onChange={setBytes} />
        <label className={styles.length}>
          <span>
            How long people talk <b>{whole.format(tokens)} tokens</b>
          </span>
          <input type="range" min={10} max={longest} step={1} value={Math.min(power, longest)} onChange={(event) => setPower(Number(event.target.value))} />
          <small>About {whole.format(Math.round((tokens * 0.75) / 100) * 100)} words, question and answer together.</small>
        </label>
      </div>

      <div className={styles.answer}>
        <p className={styles.verdict} role="status">
          {result.conversations > 1 && `It fits. About ${whole.format(result.conversations)} conversations at once.`}
          {result.conversations === 1 && "Just about. One conversation at a time."}
          {result.conversations === 0 && (result.left > 0 ? "It fits, but there's no room left to talk to it." : "Too big.")}
        </p>
        <p className={styles.after}>
          {result.conversations > 0 && (words > 120 ? "It can write much faster than you can read." : `At best it writes around ${words} ${words === 1 ? "word" : "words"} a second for one person.`)}
          {result.conversations === 0 && needed && (
            <button type="button" className="button small" onClick={() => setCards(needed)}>
              Use {needed} {needed === 1 ? "card" : "cards"}
            </button>
          )}
          {result.conversations === 0 && !needed && "Not even eight of these cards would do. Try a bigger card, or fewer bits."}
        </p>
        <Picture setup={setup} weights={result.weights} conversations={result.conversations} />
      </div>

      <div className={styles.sums}>
        <h2>The sums</h2>
        <dl>
          <div>
            <dt>The model</dt>
            <dd>
              {model.parameters} billion numbers, {bytes === 0.5 ? "half a byte" : bytes === 1 ? "one byte" : "two bytes"} each. That&apos;s <b>{gb(result.weights)}</b>, there all the time.
            </dd>
          </div>
          <div>
            <dt>One conversation</dt>
            <dd>
              For every token it keeps 2 × {model.layers} layers × {model.kvHeads} heads × {model.headSize} numbers. That&apos;s {whole.format(Math.round(kvBytesPerToken(model) / 1000))} KB a token, so <b>{gb(result.perConversation)}</b> for one conversation.
            </dd>
          </div>
          <div>
            <dt>What&apos;s left</dt>
            <dd>
              {gb(card.memory * cards)} of memory, minus {Math.round((1 - USABLE) * 100)}% the software keeps for itself, minus the model: <b>{result.left > 0 ? gb(result.left) : "nothing"}</b>.
              {result.conversations > 0 && ` Divide one by the other and you get ${whole.format(result.conversations)}.`}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

type Option<T> = { value: T; label: string; note?: string };

function Choice<T extends string | number>({ legend, options, value, onChange }: { legend: string; options: readonly Option<T>[]; value: T; onChange: (value: T) => void }) {
  return (
    <fieldset className={styles.choice}>
      <legend>{legend}</legend>
      {options.map((option) => (
        <label key={option.value}>
          <input type="radio" name={legend} checked={option.value === value} onChange={() => onChange(option.value)} />
          <span>
            {option.label}
            {option.note && <small>{option.note}</small>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

const MOST = 120;

/** The memory of the cards, drawn to scale. The model takes its place first, then every conversation gets a block. */
function Picture({ setup: { model, card, cards }, weights, conversations }: { setup: Setup; weights: number; conversations: number }) {
  const total = card.memory * cards;
  // When the model is bigger than the card, the card is what gets drawn smaller.
  const scale = 100 / Math.max(total, weights * 1.04);
  // Even the smallest model is wide enough to be seen.
  const taken = `max(${weights * scale}%, 44px)`;
  const room = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setArea({ width: entry!.contentRect.width, height: entry!.contentRect.height }));
    watch.observe(room.current!);
    return () => watch.disconnect();
  }, []);

  const shown = Math.min(conversations, MOST);
  // Nothing is drawn before the room has been measured, or it would all have to move a moment later.
  const { width, height } = area ?? { width: 0, height: 0 };
  // As large as they can be while all of them still fit.
  let size = 46;
  while (size > 7 && Math.floor((width + 5) / (size + 5)) * Math.floor((height + 5) / (size + 5)) < shown) size--;

  return (
    <div className={styles.picture} aria-hidden="true">
      <div className={styles.card} style={{ width: `${total * scale}%` }}>
        {Array.from({ length: cards }, (_, i) => (
          <i key={i} />
        ))}
        <span className={styles.kept} style={{ width: `${(1 - USABLE) * 100}%` }} />
      </div>
      {/* A card much smaller than the model has its edge where the name would be, so the name moves over. */}
      <div className={styles.model} style={{ width: taken, paddingLeft: weights > total * USABLE && total * scale < 32 ? `calc(${total * scale}% + 10px)` : undefined }}>
        <b>{model.name}</b>
        <span>{gb(weights)}</span>
      </div>
      {weights > total * USABLE && <span className={styles.frame} style={{ width: `${total * scale}%` }} />}
      <div className={styles.room} ref={room} style={{ left: `calc(${taken} + 18px)`, width: `max(0px, calc(${total * USABLE * scale}% - ${taken} - 24px))` }}>
        {Array.from({ length: area ? shown : 0 }, (_, i) => (
          <i key={i} style={{ width: size, height: size, borderRadius: Math.max(2, size * 0.18) }} />
        ))}
      </div>
      <p className={styles.labels}>
        <span>{conversations > 0 && `Each block is a conversation${conversations > shown ? `. Drawn: ${shown} of ${whole.format(conversations)}` : ""}`}</span>
        <span>
          {cards > 1 ? `${cards} × ` : ""}
          {card.name}, {gb(total)}
        </span>
      </p>
    </div>
  );
}
