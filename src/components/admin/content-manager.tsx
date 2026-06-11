"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Save, Trash2 } from "lucide-react";
import type { SiteConfig, Skill, TextBlock } from "@/lib/schema";
import { fetchJson } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input, Textarea, Label } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { TagInput } from "./tag-input";

export function ContentManager({
  config,
  blocks,
}: {
  config: SiteConfig;
  blocks: TextBlock[];
}) {
  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Content</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your identity, skills, and every editable text block on the site.
        </p>
      </div>
      <IdentityForm config={config} />
      <SkillsForm config={config} />
      <TextBlocksForm blocks={blocks} />
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
      <h2 className="mb-5 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function IdentityForm({ config }: { config: SiteConfig }) {
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState({
    name: config.name,
    role: config.role,
    tagline: config.tagline,
    email: config.email,
    location: config.location,
    availableForWork: config.availableForWork,
    socials: { ...config.socials },
    heroRoles: config.heroRoles,
  });
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      await fetchJson("/api/admin/config", { method: "PUT", body: JSON.stringify(form) });
      toast("Site identity saved");
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="Site identity">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="id-name">Name</Label>
          <Input
            id="id-name"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
        </div>
        <div>
          <Label htmlFor="id-role">Role / title</Label>
          <Input
            id="id-role"
            value={form.role}
            onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
          />
        </div>
        <div>
          <Label htmlFor="id-email">Public email</Label>
          <Input
            id="id-email"
            type="email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
          />
        </div>
        <div>
          <Label htmlFor="id-location">Location</Label>
          <Input
            id="id-location"
            value={form.location}
            onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
          />
        </div>
      </div>

      <div className="mt-5">
        <Label htmlFor="id-tagline" hint="used as the site meta description">
          Tagline
        </Label>
        <Textarea
          id="id-tagline"
          rows={2}
          value={form.tagline}
          onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))}
        />
      </div>

      <div className="mt-5">
        <Label hint="rotating typewriter text in the hero">Hero roles</Label>
        <TagInput
          value={form.heroRoles}
          onChange={(heroRoles) =>
            setForm((f) => ({ ...f, heroRoles: heroRoles.length ? heroRoles : f.heroRoles }))
          }
          max={8}
        />
      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        {(["github", "linkedin", "twitter", "website"] as const).map((key) => (
          <div key={key}>
            <Label htmlFor={`id-${key}`} className="capitalize">
              {key}
            </Label>
            <Input
              id={`id-${key}`}
              type="url"
              placeholder="https://…"
              value={form.socials[key]}
              onChange={(e) =>
                setForm((f) => ({ ...f, socials: { ...f.socials, [key]: e.target.value } }))
              }
            />
          </div>
        ))}
      </div>

      <div className="mt-6 flex items-center justify-between border-t border-border pt-5">
        <label className="flex items-center gap-3 text-sm font-medium">
          <Switch
            checked={form.availableForWork}
            onChange={(v) => setForm((f) => ({ ...f, availableForWork: v }))}
            label="Available for work badge"
          />
          Show &ldquo;available for opportunities&rdquo; badge
        </label>
        <Button onClick={save} loading={saving}>
          <Save className="h-4 w-4" /> Save
        </Button>
      </div>
    </Card>
  );
}

function SkillsForm({ config }: { config: SiteConfig }) {
  const router = useRouter();
  const toast = useToast();
  const [skills, setSkills] = useState<Skill[]>(config.skills);
  const [saving, setSaving] = useState(false);

  const update = (index: number, patch: Partial<Skill>) =>
    setSkills((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));

  async function save() {
    const cleaned = skills.filter((s) => s.name.trim() && s.category.trim());
    setSaving(true);
    try {
      await fetchJson("/api/admin/config", {
        method: "PUT",
        body: JSON.stringify({ skills: cleaned }),
      });
      toast("Skills saved");
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="Skills">
      <div className="space-y-3">
        {skills.map((skill, i) => (
          <div key={i} className="flex flex-wrap items-center gap-3 sm:flex-nowrap">
            <Input
              value={skill.name}
              onChange={(e) => update(i, { name: e.target.value })}
              placeholder="Skill name"
              aria-label="Skill name"
              className="sm:flex-1"
            />
            <Input
              value={skill.category}
              onChange={(e) => update(i, { category: e.target.value })}
              placeholder="Category"
              aria-label="Skill category"
              className="sm:w-40"
            />
            <div className="flex w-full items-center gap-3 sm:w-48">
              <input
                type="range"
                min={0}
                max={100}
                value={skill.level}
                onChange={(e) => update(i, { level: Number(e.target.value) })}
                aria-label={`${skill.name || "Skill"} level`}
                className="flex-1 accent-[rgb(var(--accent))]"
              />
              <span className="w-10 text-right font-mono text-xs text-muted-foreground">
                {skill.level}%
              </span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSkills((prev) => prev.filter((_, idx) => idx !== i))}
              aria-label="Remove skill"
              className="hover:text-red-500"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-border pt-5">
        <Button
          variant="secondary"
          onClick={() =>
            setSkills((prev) => [...prev, { name: "", category: "Frontend", level: 70 }])
          }
        >
          <Plus className="h-4 w-4" /> Add skill
        </Button>
        <Button onClick={save} loading={saving}>
          <Save className="h-4 w-4" /> Save
        </Button>
      </div>
    </Card>
  );
}

function TextBlocksForm({ blocks }: { blocks: TextBlock[] }) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(blocks.map((b) => [b.key, b.value]))
  );
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      await fetchJson("/api/admin/content", { method: "PUT", body: JSON.stringify(values) });
      toast("Text blocks saved");
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="Text blocks">
      <div className="space-y-5">
        {blocks.map((block) => (
          <div key={block.key}>
            <Label htmlFor={`tb-${block.key}`} hint="Markdown supported">
              {block.label}
            </Label>
            <Textarea
              id={`tb-${block.key}`}
              rows={block.value.length > 200 ? 6 : 3}
              value={values[block.key] ?? ""}
              onChange={(e) => setValues((v) => ({ ...v, [block.key]: e.target.value }))}
            />
          </div>
        ))}
      </div>
      <div className="mt-5 flex justify-end border-t border-border pt-5">
        <Button onClick={save} loading={saving}>
          <Save className="h-4 w-4" /> Save all
        </Button>
      </div>
    </Card>
  );
}
