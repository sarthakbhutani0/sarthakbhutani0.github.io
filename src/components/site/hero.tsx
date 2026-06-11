"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, MapPin } from "lucide-react";
import type { SiteConfig } from "@/lib/schema";
import { Markdown } from "@/components/markdown";
import { SkillOrbit } from "./skill-orbit";

function useTypewriter(words: string[]) {
  const [index, setIndex] = useState(0);
  const [text, setText] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const word = words[index % words.length];
    const delay = deleting ? 35 : text.length === word.length ? 1800 : 65;

    const timer = setTimeout(() => {
      if (!deleting && text.length === word.length) {
        setDeleting(true);
      } else if (deleting && text.length === 0) {
        setDeleting(false);
        setIndex((i) => (i + 1) % words.length);
      } else {
        setText(word.slice(0, text.length + (deleting ? -1 : 1)));
      }
    }, delay);

    return () => clearTimeout(timer);
  }, [text, deleting, index, words]);

  return text;
}

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.12 } },
};

const item = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.21, 0.47, 0.32, 0.98] } },
};

export function Hero({
  config,
  headline,
  subheadline,
}: {
  config: SiteConfig;
  headline: string;
  subheadline: string;
}) {
  const typed = useTypewriter(config.heroRoles);

  return (
    <section id="hero" className="relative overflow-hidden pb-20 pt-32 sm:pt-40">
      {/* Ambient background */}
      <div className="bg-grid pointer-events-none absolute inset-0" aria-hidden />
      <div
        className="pointer-events-none absolute -top-32 left-1/4 h-96 w-96 animate-blob rounded-full bg-indigo-500/20 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute right-1/4 top-24 h-96 w-96 animate-blob rounded-full bg-purple-500/20 blur-3xl [animation-delay:4s]"
        aria-hidden
      />

      <div className="relative mx-auto grid max-w-6xl items-center gap-16 px-4 sm:px-6 lg:grid-cols-[1.1fr_0.9fr]">
        <motion.div variants={container} initial="hidden" animate="show">
          {config.availableForWork && (
            <motion.div variants={item} className="mb-6">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-medium text-emerald-500">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                Available for opportunities
              </span>
            </motion.div>
          )}

          <motion.div variants={item}>
            <Markdown
              content={headline}
              className="[&_p]:text-4xl [&_p]:font-extrabold [&_p]:leading-[1.1] [&_p]:tracking-tight sm:[&_p]:text-6xl [&_strong]:text-gradient"
            />
          </motion.div>

          <motion.p variants={item} className="mt-6 h-8 font-mono text-lg text-accent sm:text-xl">
            {typed}
            <span className="ml-0.5 animate-pulse" aria-hidden>
              ▍
            </span>
          </motion.p>

          <motion.p variants={item} className="mt-4 max-w-xl text-base text-muted-foreground sm:text-lg">
            {subheadline}
          </motion.p>

          <motion.div variants={item} className="mt-9 flex flex-wrap items-center gap-4">
            <Link
              href="/#projects"
              className="group inline-flex h-12 items-center gap-2 rounded-xl bg-accent px-6 font-medium text-white shadow-glow transition-all hover:scale-[1.02] hover:bg-accent/90"
            >
              View my work
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link
              href="/#contact"
              className="inline-flex h-12 items-center rounded-xl border border-border bg-card px-6 font-medium transition-colors hover:bg-muted"
            >
              Get in touch
            </Link>
          </motion.div>

          {config.location && (
            <motion.p
              variants={item}
              className="mt-8 flex items-center gap-1.5 text-sm text-muted-foreground"
            >
              <MapPin className="h-4 w-4" aria-hidden />
              {config.location}
            </motion.p>
          )}
        </motion.div>

        <div className="hidden justify-center lg:flex">
          <SkillOrbit name={config.name} skills={config.skills} />
        </div>
      </div>
    </section>
  );
}
