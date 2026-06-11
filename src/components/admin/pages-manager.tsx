"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import type { CustomPage, CustomPageInput, SectionConfig } from "@/lib/schema";
import { customPageInputSchema } from "@/lib/schema";
import { fetchJson } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, ConfirmDialog } from "@/components/ui/dialog";
import { Input, Textarea, Label, FieldError } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";

export function PagesManager({
  sections,
  pages,
}: {
  sections: SectionConfig[];
  pages: CustomPage[];
}) {
  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Pages & sections</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Toggle homepage sections on or off, reorder them, and publish custom sub-pages.
        </p>
      </div>
      <SectionsCard sections={sections} />
      <CustomPagesCard pages={pages} />
    </div>
  );
}

function SectionsCard({ sections: initial }: { sections: SectionConfig[] }) {
  const router = useRouter();
  const toast = useToast();
  const [sections, setSections] = useState(initial);

  async function persist(next: SectionConfig[]) {
    setSections(next);
    try {
      await fetchJson("/api/admin/config", {
        method: "PUT",
        body: JSON.stringify({ sections: next }),
      });
      toast("Sections updated");
      router.refresh();
    } catch (err) {
      setSections(initial);
      toast(err instanceof Error ? err.message : "Failed to update sections", "error");
    }
  }

  function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= sections.length) return;
    const next = [...sections];
    [next[index], next[target]] = [next[target], next[index]];
    persist(next);
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
      <h2 className="mb-5 text-lg font-semibold">Homepage sections</h2>
      <ul className="divide-y divide-border">
        {sections.map((section, i) => (
          <li key={section.key} className="flex items-center gap-3 py-3">
            <div className="flex flex-col">
              <button
                onClick={() => move(i, -1)}
                disabled={i === 0}
                aria-label={`Move ${section.label} up`}
                className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => move(i, 1)}
                disabled={i === sections.length - 1}
                aria-label={`Move ${section.label} down`}
                className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </div>
            <span className="flex-1 text-sm font-medium">{section.label}</span>
            <Badge variant={section.enabled ? "success" : "muted"}>
              {section.enabled ? "Visible" : "Hidden"}
            </Badge>
            <Switch
              checked={section.enabled}
              onChange={(enabled) =>
                persist(sections.map((s, idx) => (idx === i ? { ...s, enabled } : s)))
              }
              label={`Toggle ${section.label}`}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

const EMPTY_PAGE: CustomPageInput = {
  title: "",
  slug: "",
  description: "",
  content: "",
  enabled: true,
  showInNav: true,
};

function CustomPagesCard({ pages }: { pages: CustomPage[] }) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<CustomPage | "new" | null>(null);
  const [deleting, setDeleting] = useState<CustomPage | null>(null);
  const [busy, setBusy] = useState(false);

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await fetchJson(`/api/admin/pages/${deleting.id}`, { method: "DELETE" });
      toast("Page deleted");
      setDeleting(null);
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Custom pages</h2>
        <Button onClick={() => setEditing("new")} size="sm">
          <Plus className="h-4 w-4" /> New page
        </Button>
      </div>

      {pages.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          No custom pages yet. Add things like /p/uses, /p/now, or /p/talks.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {pages.map((page) => (
            <li key={page.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{page.title}</p>
                <p className="truncate text-xs text-muted-foreground">/p/{page.slug}</p>
              </div>
              <Badge variant={page.enabled ? "success" : "muted"}>
                {page.enabled ? "Live" : "Hidden"}
              </Badge>
              {page.enabled && (
                <a
                  href={`/p/${page.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open /p/${page.slug}`}
                  className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setEditing(page)}
                aria-label={`Edit ${page.title}`}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setDeleting(page)}
                aria-label={`Delete ${page.title}`}
                className="hover:text-red-500"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <PageFormDialog
        key={editing === "new" ? "new" : (editing?.id ?? "closed")}
        open={editing !== null}
        page={editing === "new" ? null : editing}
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
        title="Delete page"
        description={`"/p/${deleting?.slug}" will be permanently removed.`}
      />
    </section>
  );
}

function PageFormDialog({
  open,
  page,
  onClose,
  onSaved,
}: {
  open: boolean;
  page: CustomPage | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState<CustomPageInput>(
    page
      ? {
          title: page.title,
          slug: page.slug,
          description: page.description,
          content: page.content,
          enabled: page.enabled,
          showInNav: page.showInNav,
        }
      : EMPTY_PAGE
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = customPageInputSchema.safeParse(form);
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
      if (page) {
        await fetchJson(`/api/admin/pages/${page.id}`, {
          method: "PUT",
          body: JSON.stringify(parsed.data),
        });
        toast("Page updated");
      } else {
        await fetchJson("/api/admin/pages", {
          method: "POST",
          body: JSON.stringify(parsed.data),
        });
        toast("Page created");
      }
      onSaved();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save page", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={page ? "Edit page" : "New page"} className="max-w-2xl">
      <form onSubmit={onSubmit} className="space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="pg-title">Title</Label>
            <Input
              id="pg-title"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Uses"
            />
            <FieldError message={errors.title} />
          </div>
          <div>
            <Label htmlFor="pg-slug" hint="optional">
              Slug
            </Label>
            <Input
              id="pg-slug"
              value={form.slug}
              onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
              placeholder="uses"
            />
            <FieldError message={errors.slug} />
          </div>
        </div>

        <div>
          <Label htmlFor="pg-description" hint="optional subtitle">
            Description
          </Label>
          <Input
            id="pg-description"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />
        </div>

        <div>
          <Label htmlFor="pg-content" hint="Markdown supported">
            Content
          </Label>
          <Textarea
            id="pg-content"
            rows={12}
            className="font-mono text-xs"
            value={form.content}
            onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
          />
          <FieldError message={errors.content} />
        </div>

        <div className="flex flex-wrap gap-8 border-t border-border pt-5">
          <label className="flex items-center gap-3 text-sm font-medium">
            <Switch
              checked={form.enabled}
              onChange={(v) => setForm((f) => ({ ...f, enabled: v }))}
              label="Page live"
            />
            Live
          </label>
          <label className="flex items-center gap-3 text-sm font-medium">
            <Switch
              checked={form.showInNav}
              onChange={(v) => setForm((f) => ({ ...f, showInNav: v }))}
              label="Show in navigation"
            />
            Show in navigation
          </label>
        </div>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {page ? "Save changes" : "Create page"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
