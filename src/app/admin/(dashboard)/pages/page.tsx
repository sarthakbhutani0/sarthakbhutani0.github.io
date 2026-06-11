import { getPages, getSiteConfig } from "@/lib/data";
import { PagesManager } from "@/components/admin/pages-manager";

export const dynamic = "force-dynamic";

export default async function AdminPagesPage() {
  const [config, pages] = await Promise.all([getSiteConfig(), getPages()]);
  return (
    <div className="mx-auto max-w-4xl">
      <PagesManager sections={config.sections} pages={pages} />
    </div>
  );
}
