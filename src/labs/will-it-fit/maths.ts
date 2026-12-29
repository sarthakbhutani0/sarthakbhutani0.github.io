/**
 * How much GPU memory a language model needs to answer questions.
 *
 * Two things fill the card: the model's weights, which are there all the time, and the notes
 * it keeps about every conversation (the KV cache), which grow with each word.
 */
export interface Model {
  name: string;
  /** Billions of parameters. */
  parameters: number;
  layers: number;
  /** Heads that keep keys and values. Fewer than the attention heads in most newer models. */
  kvHeads: number;
  /** Numbers per head. */
  headSize: number;
  /** The longest conversation it was made for, in tokens. */
  context: number;
}

export interface Card {
  name: string;
  /** Gigabytes, as printed on the box. */
  memory: number;
  /** Gigabytes per second between the memory and the chip. */
  bandwidth: number;
}

/** From each model's published config.json. */
export const MODELS: Model[] = [
  { name: "Llama 3.2 3B", parameters: 3.21, layers: 28, kvHeads: 8, headSize: 128, context: 131072 },
  { name: "Mistral 7B v0.3", parameters: 7.25, layers: 32, kvHeads: 8, headSize: 128, context: 32768 },
  { name: "Llama 3.1 8B", parameters: 8.03, layers: 32, kvHeads: 8, headSize: 128, context: 131072 },
  { name: "Qwen2.5 14B", parameters: 14.77, layers: 48, kvHeads: 8, headSize: 128, context: 32768 },
  { name: "Qwen2.5 32B", parameters: 32.76, layers: 64, kvHeads: 8, headSize: 128, context: 32768 },
  { name: "Llama 3.1 70B", parameters: 70.55, layers: 80, kvHeads: 8, headSize: 128, context: 131072 },
];

/** From NVIDIA's data sheets. */
export const CARDS: Card[] = [
  { name: "T4", memory: 16, bandwidth: 320 },
  { name: "RTX 4090", memory: 24, bandwidth: 1008 },
  { name: "A10G", memory: 24, bandwidth: 600 },
  { name: "L40S", memory: 48, bandwidth: 864 },
  { name: "A100 80 GB", memory: 80, bandwidth: 2039 },
  { name: "H100 SXM", memory: 80, bandwidth: 3350 },
  { name: "H200", memory: 141, bandwidth: 4800 },
];

/** Bytes per number. */
export const PRECISIONS = [
  { name: "16-bit", bytes: 2, note: "as released" },
  { name: "8-bit", bytes: 1, note: "half the size" },
  { name: "4-bit", bytes: 0.5, note: "a quarter, with some loss in quality" },
] as const;

/** Serving software keeps a share of the card free for its own work. vLLM uses 90% unless told otherwise. */
export const USABLE = 0.9;

export interface Setup {
  model: Model;
  card: Card;
  cards: number;
  /** Bytes per weight. */
  weightBytes: number;
  /** Tokens in each conversation: the question, everything before it, and the answer. */
  tokens: number;
}

export interface Verdict {
  /** All in gigabytes, across all cards. */
  weights: number;
  perConversation: number;
  usable: number;
  left: number;
  /** Conversations of that length it can hold at the same moment. */
  conversations: number;
  /**
   * Words can't come out faster than the weights can be read, because every one of them is
   * needed for every word. This is that ceiling for a single conversation, in tokens a second.
   */
  ceiling: number;
}

/** Two numbers, a key and a value, for every layer and head, kept as 16-bit. */
export const kvBytesPerToken = (model: Model) => 2 * model.layers * model.kvHeads * model.headSize * 2;

const GB = 1e9;

export function verdict({ model, card, cards, weightBytes, tokens }: Setup): Verdict {
  const weights = model.parameters * weightBytes;
  const perConversation = (kvBytesPerToken(model) * tokens) / GB;
  const usable = card.memory * cards * USABLE;
  const left = usable - weights;
  return {
    weights,
    perConversation,
    usable,
    left,
    conversations: left > 0 ? Math.floor(left / perConversation) : 0,
    ceiling: left > 0 ? (card.bandwidth * cards) / weights : 0,
  };
}

/** The fewest cards that hold the model and at least one conversation. Splitting usually works in powers of two. */
export function cardsNeeded(setup: Omit<Setup, "cards">, most = 64): number | null {
  for (let cards = 1; cards <= most; cards *= 2) if (verdict({ ...setup, cards }).conversations > 0) return cards;
  return null;
}
