/**
 * The labs that are always there. "On call" isn't one of them: it comes and goes with its drills.
 *
 * This list puts a lab on the labs page, in the search, in the sitemap, on its share image and
 * in the check after a deploy. The page itself lives in src/app/(site)/labs/<slug>/.
 */
import type { Area } from "./areas.ts";

export interface Lab {
  slug: string;
  title: string;
  area: Area;
  /** What it says on its card. */
  intro: string;
  /** Other words it should be found by. */
  words: string;
  /** Something you're still learning yourself. */
  learning?: boolean;
}

export const LABS: Lab[] = [
  {
    slug: "order-book", title: "Order book", area: "low-latency", learning: true,
    intro: "The queue inside every stock exchange. Trade in it, then race two versions of it on your own machine.",
    words: "hft trading market latency exchange",
  },
  {
    slug: "will-it-fit", title: "Will it fit?", area: "ai",
    intro: "Pick a model and pick a GPU. It works out how many people can use it before the memory runs out.",
    words: "gpu calculator memory vram llm model size",
  },
];
