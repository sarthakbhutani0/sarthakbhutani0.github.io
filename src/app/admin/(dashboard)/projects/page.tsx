import { getAllProjects, getMedia } from "@/lib/data";
import { ProjectsManager } from "@/components/admin/projects-manager";

export const dynamic = "force-dynamic";

export default async function AdminProjectsPage() {
  const [projects, media] = await Promise.all([getAllProjects(), getMedia()]);
  return (
    <div className="mx-auto max-w-4xl">
      <ProjectsManager projects={projects} media={media} />
    </div>
  );
}
