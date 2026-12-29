import type { Metadata } from "next";
import { ClusterProvider } from "@/components/cluster/provider";
import { Studio } from "@/components/cluster/studio";
import { ContentProvider } from "@/components/content-provider";
import { withoutBodies } from "@/lib/content/public";
import { content } from "@/lib/content/build";

export const metadata: Metadata = { robots: { index: false } };

/** Where scripts/finish.ts photographs the 3D scene. Removed from the site afterwards. */
export default function StillsPage() {
  return (
    <ContentProvider initial={withoutBodies(content)}>
      <ClusterProvider>
        <Studio />
      </ClusterProvider>
    </ContentProvider>
  );
}
