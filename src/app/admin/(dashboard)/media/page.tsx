import { getMedia } from "@/lib/data";
import { MediaManager } from "@/components/admin/media-manager";

export const dynamic = "force-dynamic";

export default async function AdminMediaPage() {
  const media = await getMedia();
  return (
    <div className="mx-auto max-w-5xl">
      <MediaManager media={media} />
    </div>
  );
}
