import { getSiteConfig, getTextBlocks } from "@/lib/data";
import { ContentManager } from "@/components/admin/content-manager";

export const dynamic = "force-dynamic";

export default async function AdminContentPage() {
  const [config, blocks] = await Promise.all([getSiteConfig(), getTextBlocks()]);
  return (
    <div className="mx-auto max-w-4xl">
      <ContentManager config={config} blocks={Object.values(blocks)} />
    </div>
  );
}
