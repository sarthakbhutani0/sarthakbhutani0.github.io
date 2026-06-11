"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, ExternalLink, Github, Sparkles, X } from "lucide-react";
import type { Project } from "@/lib/schema";
import { cn, gradientFor } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Markdown } from "@/components/markdown";
import { SectionHeading } from "./reveal";

export function ProjectsGallery({ projects }: { projects: Project[] }) {
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [selected, setSelected] = useState<Project | null>(null);

  const tags = useMemo(
    () => Array.from(new Set(projects.flatMap((p) => p.tags))).sort(),
    [projects]
  );

  const visible = useMemo(
    () => (activeTag ? projects.filter((p) => p.tags.includes(activeTag)) : projects),
    [projects, activeTag]
  );

  return (
    <section id="projects" className="scroll-mt-20 py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="Work"
          title="Selected projects"
          description="A few things I've designed, built, and shipped. Click any card for the full story."
        />

        {tags.length > 0 && (
          <div className="mb-10 flex flex-wrap justify-center gap-2">
            <FilterPill active={activeTag === null} onClick={() => setActiveTag(null)}>
              All
            </FilterPill>
            {tags.map((tag) => (
              <FilterPill key={tag} active={activeTag === tag} onClick={() => setActiveTag(tag)}>
                {tag}
              </FilterPill>
            ))}
          </div>
        )}

        <motion.div layout className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {visible.map((project) => (
              <ProjectCard key={project.id} project={project} onOpen={() => setSelected(project)} />
            ))}
          </AnimatePresence>
        </motion.div>

        {visible.length === 0 && (
          <p className="py-12 text-center text-muted-foreground">No projects match this filter.</p>
        )}
      </div>

      <ProjectModal project={selected} onClose={() => setSelected(null)} />
    </section>
  );
}

function FilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "rounded-full border px-4 py-1.5 text-sm font-medium transition-all",
        active
          ? "border-accent bg-accent text-white shadow-glow"
          : "border-border bg-card text-muted-foreground hover:border-accent/40 hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}

function ProjectCard({ project, onOpen }: { project: Project; onOpen: () => void }) {
  return (
    <motion.article
      layout
      layoutId={`project-card-${project.id}`}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.3 }}
      className="group cursor-pointer overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-shadow hover:shadow-xl hover:shadow-accent/5"
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="relative aspect-[16/10] overflow-hidden">
        {project.coverImage ? (
          // Uploaded media is served via our own route; skip the Next.js optimizer.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={project.coverImage}
            alt={project.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div
            className={cn(
              "flex h-full w-full items-center justify-center bg-gradient-to-br transition-transform duration-500 group-hover:scale-105",
              gradientFor(project.title)
            )}
          >
            <Sparkles className="h-10 w-10 text-white/70" aria-hidden />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
        <span className="absolute bottom-3 right-3 flex translate-y-2 items-center gap-1 rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-zinc-900 opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
          View case study <ArrowUpRight className="h-3 w-3" />
        </span>
        {project.featured && (
          <span className="absolute left-3 top-3 rounded-full bg-accent px-2.5 py-1 text-[11px] font-semibold text-white shadow">
            Featured
          </span>
        )}
      </div>

      <div className="p-5">
        <h3 className="mb-2 text-lg font-semibold transition-colors group-hover:text-accent">
          {project.title}
        </h3>
        <p className="mb-4 line-clamp-2 text-sm text-muted-foreground">{project.summary}</p>
        <div className="flex flex-wrap gap-1.5">
          {project.tags.map((tag) => (
            <Badge key={tag}>{tag}</Badge>
          ))}
        </div>
      </div>
    </motion.article>
  );
}

function ProjectModal({ project, onClose }: { project: Project | null; onClose: () => void }) {
  useEffect(() => {
    if (!project) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [project, onClose]);

  return (
    <AnimatePresence>
      {project && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden
          />
          <motion.div
            layoutId={`project-card-${project.id}`}
            transition={{ type: "spring", duration: 0.45, bounce: 0.12 }}
            role="dialog"
            aria-modal="true"
            aria-label={project.title}
            className="relative max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-border bg-card shadow-2xl"
          >
            <div className="relative aspect-[21/9] overflow-hidden">
              {project.coverImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={project.coverImage}
                  alt={project.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div
                  className={cn(
                    "flex h-full w-full items-center justify-center bg-gradient-to-br",
                    gradientFor(project.title)
                  )}
                >
                  <Sparkles className="h-12 w-12 text-white/70" aria-hidden />
                </div>
              )}
              <button
                onClick={onClose}
                aria-label="Close project details"
                className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur transition-colors hover:bg-black/70"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 sm:p-8">
              <div className="mb-2 flex flex-wrap gap-1.5">
                {project.tags.map((tag) => (
                  <Badge key={tag} variant="accent">
                    {tag}
                  </Badge>
                ))}
              </div>
              <h2 className="mb-4 text-2xl font-bold tracking-tight sm:text-3xl">
                {project.title}
              </h2>

              {(project.liveUrl || project.repoUrl) && (
                <div className="mb-6 flex flex-wrap gap-3">
                  {project.liveUrl && (
                    <a
                      href={project.liveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent/90"
                    >
                      <ExternalLink className="h-4 w-4" /> Live demo
                    </a>
                  )}
                  {project.repoUrl && (
                    <a
                      href={project.repoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-muted"
                    >
                      <Github className="h-4 w-4" /> Source code
                    </a>
                  )}
                </div>
              )}

              <Markdown content={project.description} className="text-muted-foreground [&_h3]:text-foreground [&_h4]:text-foreground [&_strong]:text-foreground" />

              {project.techStack.length > 0 && (
                <div className="mt-8 border-t border-border pt-6">
                  <h3 className="mb-3 text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                    Tech stack
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {project.techStack.map((tech) => (
                      <span
                        key={tech}
                        className="rounded-lg border border-border bg-muted px-3 py-1.5 font-mono text-xs"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {project.gallery.length > 0 && (
                <div className="mt-8 border-t border-border pt-6">
                  <h3 className="mb-3 text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                    Gallery
                  </h3>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {project.gallery.map((url) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={url}
                        src={url}
                        alt=""
                        loading="lazy"
                        className="aspect-video w-full rounded-lg border border-border object-cover"
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
