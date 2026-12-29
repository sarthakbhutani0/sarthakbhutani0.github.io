import type { Metadata } from "next";
import { LateEntry } from "@/components/lost/late-entry";
import { Shell } from "@/components/shell/shell";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <Shell>
      <LateEntry />
    </Shell>
  );
}
