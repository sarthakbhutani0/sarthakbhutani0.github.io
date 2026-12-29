import type { Metadata } from "next";
import { LibraryPage } from "@/components/library/library-page";
import { pageMetadata } from "@/lib/content/entries";

export const metadata: Metadata = pageMetadata({
  title: "Library: what to read and watch about infrastructure",
  description: "Talks, courses, books and docs about Kubernetes, KVM, GPUs, low latency networking and reliability, each with a line about why it's worth your time.",
  path: "/library/",
  image: "library",
});

export default function Library() {
  return <LibraryPage />;
}
