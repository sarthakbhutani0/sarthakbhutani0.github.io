import type { Metadata } from "next";
import { LabsIndex } from "@/components/labs/labs-index";
import { pageMetadata } from "@/lib/content/entries";

export const metadata: Metadata = pageMetadata({
  title: "Labs",
  description: "Fix a broken Linux server or Kubernetes cluster in your browser, trade in a working order book, and find out which GPU a language model needs.",
  path: "/labs/",
  image: "labs",
});

export default function Labs() {
  return <LabsIndex />;
}
