"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Reorder, useDragControls } from "framer-motion";
import { GripVertical, Pencil, Plus, Trash2 } from "lucide-react";
import type { MediaAsset, Project, ProjectInput } from "@/lib/schema";
import { projectInputSchema } from "@/lib/schema";
import { cn, fetchJson, formatDate, gradientFor } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, ConfirmDialog } from "@/components/ui/dialog";
import { Input, Textarea, Label, FieldError } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { TagInput } from "./tag-input";

const EMPTY_FORM: ProjectInput = {
  title: "",
  slug: "",
  summary: "",
  description: "",
  tags: [],
  techStack: [],
  coverImage: null,
  gallery: [],
  liveUrl: "",
  repoUrl: "",
  featured: false,
  published: true,
};

export function ProjectsManager({
  projects,
  media,
}: {
  projects: Project[];
  media: MediaAsset[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [order, setOrder] = useState(projects.map((p) => p.id));
  const [editing, setEditing] = useState<Project | "new" | null>(null);
  const [deleting, setDeleting] = useState<Project | null>(null);
  const [busy, setBusy] = useState(false);

  // Keep local order in sync when the server list changes (create/delete).
  const serverIds = projects.map((p) => p.id);
  if (
    serverIds.length !== order.length ||
    serverIds.some((id) => !order.includes(id))
  ) {
    setOrder(serverIds);
  }

  const byId = new Map(projects.map((p) => [p.id, p]));
  const ordered = order.map((id) => byId.get(id)).filter((p): p is Project => !!p);

  async function persistOrder(ids: string[]) {
    try {
      await fetchJson("/api/admin/projects/reorder", {
        method: "POST",
        body: JSON.stringify({ ids }),
      });
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save order", "error");
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await fetchJson(`/api/admin/projects/${deleting.id}`, { method: "DELETE" });
      toast("Project deleted");
      setDeleting(null);
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Projects</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Drag to reorder — the order here is the order on the site.
          </p>
        </div>
        <Button onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" /> New project
        </Button>
      </div>

      {ordered.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-12 text-center text-sm text-muted-foreground">
          No projects yet. Create your first one!
        </p>
      ) : (
        <Reorder.Group
          axis="y"
          values={order}
          onReorder={setOrder}
          className="space-y-3"
        >
          {ordered.map((project) => (
            <ProjectRow
              key={project.id}
              project={project}
              onEdit={() => setEditing(project)}
              onDelete={() => setDeleting(project)}
              onDragEnd={() => persistOrder(order)}
            />
          ))}
        </Reorder.Group>
      )}

      <ProjectFormDialog
        key={editing === "new" ? "new" : (editing?.id ?? "closed")}
        open={editing !== null}
        project={editing === "new" ? null : editing}
        media={media}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          router.refresh();
        }}
      />

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={busy}
        title="Delete project"
        description={`"${deleting?.title}" will be permanently removed from your site. This cannot be undone.`}
      />
    </div>
  );
}

function ProjectRow({
  project,
  onEdit,
  onDelete,
  onDragEnd,
}: {
  project: Project;
  onEdit: () => void;
  onDelete: () => void;
  onDragEnd: () => void;
}) {
  const controls = useDragControls();

  return (
    <Reorder.Item
      value={project.id}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDragEnd}
      className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm"
    >
      <button
        className="cursor-grab touch-none p-1 text-muted-foreground active:cursor-grabbing"
        onPointerDown={(e) => controls.start(e)}
        aria-label="Drag to reorder"
      >
        <GripVertical className="h-4 w-4" />
      </button>

      <div
        className={cn(
          "h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-gradient-to-br",
          !project.coverImage && gradientFor(project.title)
        )}
      >
        {project.coverImage && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={project.coverImage} alt="" className="h-full w-full object-cover" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{project.title}</p>
        <p className="truncate text-xs text-muted-foreground">
          /{project.slug} · updated {formatDate(project.updatedAt)}
        </p>
      </div>

      <div className="hidden items-center gap-1.5 sm:flex">
        {project.featured && <Badge variant="accent">Featured</Badge>}
        <Badge variant={project.published ? "success" : "muted"}>
          {project.published ? "Published" : "Draft"}
        </Badge>
      </div>

      <Button variant="ghost" size="icon" onClick={onEdit} aria-label="Edit project">
        <Pencil className="h-4 w-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        onClick={onDelete}
        aria-label="Delete project"
        className="hover:text-red-500"
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </Reorder.Item>
  );
}

function ProjectFormDialog({
  open,
  project,
  media,
  onClose,
  onSaved,
}: {
  open: boolean;
  project: Project | null;
  media: MediaAsset[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState<ProjectInput>(
    project
      ? {
          title: project.title,
          slug: project.slug,
          summary: project.summary,
          description: project.description,
          tags: project.tags,
          techStack: project.techStack,
          coverImage: project.coverImage,
          gallery: project.gallery,
          liveUrl: project.liveUrl,
          repoUrl: project.repoUrl,
          featured: project.featured,
          published: project.published,
        }
      : EMPTY_FORM
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof ProjectInput>(key: K, value: ProjectInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = projectInputSchema.safeParse(form);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      if (project) {
        await fetchJson(`/api/admin/projects/${project.id}`, {
          method: "PUT",
          body: JSON.stringify(parsed.data),
        });
        toast("Project updated");
      } else {
        await fetchJson("/api/admin/projects", {
          method: "POST",
          body: JSON.stringify(parsed.data),
        });
        toast("Project created");
      }
      onSaved();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save project", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={project ? "Edit project" : "New project"}
      className="max-w-3xl"
    >
      <form onSubmit={onSubmit} className="space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="p-title">Title</Label>
            <Input
              id="p-title"
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder="My awesome project"
            />
            <FieldError message={errors.title} />
          </div>
          <div>
            <Label htmlFor="p-slug" hint="optional — generated from title">
              Slug
            </Label>
            <Input
              id="p-slug"
              value={form.slug}
              onChange={(e) => set("slug", e.target.value)}
              placeholder="my-awesome-project"
            />
            <FieldError message={errors.slug} />
          </div>
        </div>

        <div>
          <Label htmlFor="p-summary" hint="short card description">
            Summary
          </Label>
          <Textarea
            id="p-summary"
            rows={2}
            value={form.summary}
            onChange={(e) => set("summary", e.target.value)}
          />
          <FieldError message={errors.summary} />
        </div>

        <div>
          <Label htmlFor="p-description" hint="Markdown supported">
            Case study
          </Label>
          <Textarea
            id="p-description"
            rows={8}
            className="font-mono text-xs"
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
          />
          <FieldError message={errors.description} />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <Label hint="used for gallery filters">Tags</Label>
            <TagInput value={form.tags} onChange={(tags) => set("tags", tags)} max={12} />
          </div>
          <div>
            <Label>Tech stack</Label>
            <TagInput
              value={form.techStack}
              onChange={(stack) => set("techStack", stack)}
              max={24}
            />
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="p-live">Live URL</Label>
            <Input
              id="p-live"
              type="url"
              value={form.liveUrl}
              onChange={(e) => set("liveUrl", e.target.value)}
              placeholder="https://…"
            />
            <FieldError message={errors.liveUrl} />
          </div>
          <div>
            <Label htmlFor="p-repo">Repository URL</Label>
            <Input
              id="p-repo"
              type="url"
              value={form.repoUrl}
              onChange={(e) => set("repoUrl", e.target.value)}
              placeholder="https://github.com/…"
            />
            <FieldError message={errors.repoUrl} />
          </div>
        </div>

        <div>
          <Label hint="click to select">Cover image</Label>
          <MediaGridPicker
            media={media}
            selected={form.coverImage ? [form.coverImage] : []}
            onToggle={(url) => set("coverImage", form.coverImage === url ? null : url)}
          />
        </div>

        <div>
          <Label hint="shown inside the case study">Gallery images</Label>
          <MediaGridPicker
            media={media}
            selected={form.gallery}
            onToggle={(url) =>
              set(
                "gallery",
                form.gallery.includes(url)
                  ? form.gallery.filter((u) => u !== url)
                  : [...form.gallery, url]
              )
            }
          />
        </div>

        <div className="flex flex-wrap gap-8 border-t border-border pt-5">
          <label className="flex items-center gap-3 text-sm font-medium">
            <Switch checked={form.published} onChange={(v) => set("published", v)} label="Published" />
            Published
          </label>
          <label className="flex items-center gap-3 text-sm font-medium">
            <Switch checked={form.featured} onChange={(v) => set("featured", v)} label="Featured" />
            Featured
          </label>
        </div>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {project ? "Save changes" : "Create project"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function MediaGridPicker({
  media,
  selected,
  onToggle,
}: {
  media: MediaAsset[];
  selected: string[];
  onToggle: (url: string) => void;
}) {
  if (media.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
        No images in your media library yet — upload some in the Media section.
      </p>
    );
  }
  return (
    <div className="grid max-h-44 grid-cols-4 gap-2 overflow-y-auto rounded-lg border border-border p-2 sm:grid-cols-6">
      {media.map((asset) => {
        const isSelected = selected.includes(asset.url);
        return (
          <button
            key={asset.id}
            type="button"
            onClick={() => onToggle(asset.url)}
            className={cn(
              "relative aspect-square overflow-hidden rounded-md border-2 transition-all",
              isSelected
                ? "border-accent ring-2 ring-accent/30"
                : "border-transparent opacity-80 hover:opacity-100"
            )}
            aria-pressed={isSelected}
            title={asset.alt || asset.originalName}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={asset.url} alt={asset.alt} className="h-full w-full object-cover" />
          </button>
        );
      })}
    </div>
  );
}
