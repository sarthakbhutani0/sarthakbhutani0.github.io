import type { Metadata } from "next";
import { OnCallIndex } from "@/components/labs/labs-index";
import { pageMetadata } from "@/lib/content/entries";

export const metadata: Metadata = pageMetadata({
  title: "On call: practise fixing Linux, Kubernetes and network problems",
  description: "Free troubleshooting practice in your browser. A pager goes off, you get a terminal, and something is broken: a full disk, a pod stuck in Pending, DNS, MTU.",
  path: "/labs/on-call/",
  image: "labs-on-call",
});

export default function OnCall() {
  return <OnCallIndex />;
}
