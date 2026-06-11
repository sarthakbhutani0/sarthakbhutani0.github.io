"use client";

import { motion } from "framer-motion";
import type { Skill } from "@/lib/schema";

/**
 * Animated hero visual: the owner's initials at the center with two
 * counter-rotating rings of skill chips orbiting around them. Chips
 * counter-rotate against their ring so the labels stay upright.
 */
export function SkillOrbit({ name, skills }: { name: string; skills: Skill[] }) {
  const top = [...skills].sort((a, b) => b.level - a.level);
  const inner = top.slice(0, 5);
  const outer = top.slice(5, 12);

  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.8, delay: 0.3, ease: [0.21, 0.47, 0.32, 0.98] }}
      className="relative h-[420px] w-[420px]"
      aria-hidden
    >
      {/* Glow + ring outlines */}
      <div className="absolute inset-0 rounded-full bg-accent/5 blur-2xl" />
      <div className="absolute inset-[60px] rounded-full border border-dashed border-border" />
      <div className="absolute inset-[140px] rounded-full border border-dashed border-border" />

      {/* Center identity */}
      <div className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
        <div className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 text-3xl font-bold text-white shadow-glow">
          {initials}
        </div>
        <motion.div
          className="absolute inset-0 rounded-full border-2 border-accent/40"
          animate={{ scale: [1, 1.35], opacity: [0.6, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeOut" }}
        />
      </div>

      <Ring skills={inner} radius={105} duration={32} direction={1} />
      <Ring skills={outer} radius={185} duration={48} direction={-1} />
    </motion.div>
  );
}

function Ring({
  skills,
  radius,
  duration,
  direction,
}: {
  skills: Skill[];
  radius: number;
  duration: number;
  direction: 1 | -1;
}) {
  if (skills.length === 0) return null;

  return (
    <motion.div
      className="absolute inset-0"
      animate={{ rotate: 360 * direction }}
      transition={{ duration, repeat: Infinity, ease: "linear" }}
    >
      {skills.map((skill, i) => {
        const angle = (360 / skills.length) * i;
        return (
          <div
            key={skill.name}
            className="absolute left-1/2 top-1/2"
            style={{
              transform: `rotate(${angle}deg) translateX(${radius}px) rotate(${-angle}deg)`,
            }}
          >
            {/* Counter-rotate against the ring so chips stay upright */}
            <motion.span
              className="block -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border border-border bg-card/90 px-3 py-1.5 text-xs font-medium shadow-sm backdrop-blur"
              animate={{ rotate: -360 * direction }}
              transition={{ duration, repeat: Infinity, ease: "linear" }}
            >
              {skill.name}
            </motion.span>
          </div>
        );
      })}
    </motion.div>
  );
}
