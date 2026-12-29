import type { Metadata } from "next";
import { Card } from "@/components/card/card";
import { ContentProvider } from "@/components/content-provider";
import { withoutBodies } from "@/lib/content/public";
import { content } from "@/lib/content/build";

export const metadata: Metadata = { robots: { index: false } };

/** Photographed by scripts/finish.ts to make link previews, then removed from the site. */
export default function CardPage() {
  return (
    <ContentProvider initial={withoutBodies(content)}>
      <Card />
    </ContentProvider>
  );
}
