import type { Metadata } from "next";
import { WillItFitPage } from "@/components/labs/lab-pages";
import { pageMetadata } from "@/lib/content/entries";

export const metadata: Metadata = pageMetadata({
  title: "Will it fit? A GPU memory calculator for language models",
  description: "Pick a model like Llama 3.1 or Qwen2.5 and a GPU like an H100 or an RTX 4090. See if it fits in memory and how many conversations it can hold at once, with the sums.",
  path: "/labs/will-it-fit/",
  image: "labs-will-it-fit",
});

export default function WillItFit() {
  return <WillItFitPage />;
}
