"use client";

import { motion } from "framer-motion";
import type { Skill } from "@/lib/schema";
import { Reveal, SectionHeading } from "./reveal";

export function Skills({ skills }: { skills: Skill[] }) {
  const categories = Array.from(new Set(skills.map((s) => s.category)));

  return (
    <section id="skills" className="scroll-mt-20 border-y border-border bg-muted/40 py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="Skills"
          title="Tools of the trade"
          description="The technologies I reach for to take products from idea to production."
        />
        <div className="grid gap-6 sm:grid-cols-2">
          {categories.map((category, ci) => (
            <Reveal key={category} delay={ci * 0.08}>
              <div className="h-full rounded-2xl border border-border bg-card p-6 shadow-sm">
                <h3 className="mb-5 text-sm font-semibold uppercase tracking-widest text-accent">
                  {category}
                </h3>
                <ul className="space-y-4">
                  {skills
                    .filter((s) => s.category === category)
                    .map((skill) => (
                      <li key={skill.name}>
                        <div className="mb-1.5 flex items-center justify-between text-sm">
                          <span className="font-medium">{skill.name}</span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {skill.level}%
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                          <motion.div
                            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-purple-500"
                            initial={{ width: 0 }}
                            whileInView={{ width: `${skill.level}%` }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.9, ease: [0.21, 0.47, 0.32, 0.98] }}
                          />
                        </div>
                      </li>
                    ))}
                </ul>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
