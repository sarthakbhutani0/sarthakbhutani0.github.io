"use client";

/** Finds any entry, any screen and any word you've written, and starts new things. */
import { useCallback, useMemo } from "react";
import { ArrowRight, ArrowUpRight, Award, Bell, BookOpen, Briefcase, CircleHelp, FileText, Layers, LogOut, MessageCircle, Moon, Plus, Search, Sun, Wrench } from "@/components/icons";
import { Chooser, type Choice } from "@/components/search/chooser";
import { switchTheme, useNight } from "@/components/shell/theme";
import type { Skill } from "@/lib/content/schema";
import { find, wanted, type Bodies, type Doc } from "@/lib/search";
import { local } from "@/lib/site";
import { collections } from "./collections";
import { leave } from "./router";
import { useStore } from "./store";

export interface Place {
  path: string;
  label: string;
}

/** The same pictures the site's own search uses. Anything else is a sheet of paper. */
const ICONS: Record<string, typeof Bell> = {
  pages: Layers, drills: Bell, library: BookOpen, questions: CircleHelp, work: Briefcase, projects: Briefcase, skills: Wrench, certificates: Award, messages: MessageCircle,
};

const goTo = (path: string) => (location.hash = `#/${path}`);
/** Marks that mean something in Markdown and nothing to somebody searching. */
const plain = (markdown: string) => markdown.replace(/[#*_`>|]|\]\([^)]*\)|\[/g, " ").replace(/\s+/g, " ");

export default function Finder({ places, signOut, close }: { places: Place[]; signOut: () => void; close: () => void }) {
  const { rows, messages } = useStore();
  const night = useNight();

  const { docs, bodies } = useMemo(() => {
    const docs: Doc[] = [];
    const bodies: Bodies = {};
    for (const collection of collections) {
      for (const row of rows[collection.name]) {
        const url = `${collection.path}/${row.id}`;
        const skills = collection.name === "skill_groups" ? (row.skills as Skill[]).map((skill) => skill.name) : [];
        docs.push({ url, title: collection.title(row) || "Untitled", kind: collection.one[0]!.toUpperCase() + collection.one.slice(1), summary: collection.detail(row), words: [...((row.tags as string[] | undefined) ?? []), ...skills, row.slug ?? "", row.status ?? ""].join(" ") });
        const long = [row.body, row.answer, row.lesson, row.story, row.note].filter((part) => typeof part === "string" && part !== "").join(" ");
        if (long) bodies[url] = plain(long);
      }
    }
    for (const message of messages) {
      const url = `messages/${message.id}`;
      docs.push({ url, title: message.name, kind: "Message", summary: message.body, words: message.email });
    }
    return { docs, bodies };
  }, [rows, messages]);

  const commands = useMemo(() => {
    const kind = "Do it";
    const start = (path: string, one: string, words: string) => ({ id: `new-${path}`, kind, title: `New ${one}`, words, icon: <Plus size={20} />, run: () => goTo(`${path}/new`) });
    return [
      ...collections.map(({ path, one }) => start(path, one, "add create write start")),
      { id: "site", kind, title: "See your site", words: "open view home visit", icon: <ArrowUpRight size={20} />, run: () => void window.open(local("/"), "_blank", "noopener") },
      { id: "lights", kind, stay: true, title: night ? "Turn the lights on" : "Turn the lights off", words: "dark light night day mode theme", icon: night ? <Sun size={20} /> : <Moon size={20} />, run: switchTheme },
      { id: "out", kind, title: "Sign out", words: "leave log out exit", icon: <LogOut size={20} />, run: () => leave(signOut) },
      ...places.map(({ path, label }) => ({ id: `go-${path}`, kind: "Go to", title: label, words: path, icon: <ArrowRight size={20} />, run: () => goTo(path) })),
    ];
  }, [night, places, signOut]);

  const choicesFor = useCallback(
    (words: string): Choice[] => {
      if (!words) return commands.filter(({ id }) => ["new-posts", "new-drills", "site", "lights"].includes(id));
      return [
        ...wanted(commands, words).slice(0, 5),
        ...find(docs, words, bodies, 14).map((doc) => {
          const Icon = ICONS[doc.url.split("/")[0]!] ?? FileText;
          return { id: doc.url, title: doc.title, kind: doc.kind, summary: doc.piece ?? doc.summary, icon: <Icon size={19} />, run: () => goTo(doc.url) };
        }),
      ];
    },
    [commands, docs, bodies],
  );

  return (
    <Chooser
      label="Find something to edit, or type a command"
      placeholder="Find anything"
      choicesFor={choicesFor}
      close={close}
      nothing={(words) => (
        <>
          <span className="sign">
            <Search size={24} aria-hidden="true" />
          </span>
          <p>You haven&apos;t written about “{words}” yet.</p>
        </>
      )}
    />
  );
}
