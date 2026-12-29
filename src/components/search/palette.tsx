"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useCluster } from "@/components/cluster/provider";
import { useContent } from "@/components/content-provider";
import { Award, Bell, BookOpen, Briefcase, CircleHelp, Download, FileText, FlaskConical, Layers, MessageCircle, Moon, Plug, Plus, Search, Sun, Unplug, Wrench } from "@/components/icons";
import { switchTheme, useNight } from "@/components/shell/theme";
import { hasDatabase } from "@/lib/api";
import { docsOf, find, wanted, type Bodies, type Found } from "@/lib/search";
import { local } from "@/lib/site";
import { Chooser, type Choice } from "./chooser";

/** Everything else is something to read. */
const ICONS: Record<string, typeof Bell> = {
  Area: Layers, Project: Briefcase, Job: Briefcase, Lab: FlaskConical, Drill: Bell, Skill: Wrench, Certification: Award, Answer: CircleHelp, Library: BookOpen,
};

let kept: Promise<Bodies> | null = null;
/** The words inside every post, once per visit. Without them the search still knows every title. */
const fetchBodies = () =>
  (kept ??= fetch(local("/search.json"))
    .then((response) => (response.ok ? (response.json() as Promise<Bodies>) : {}))
    .catch(() => ((kept = null), {})));

/** Finds things, and does things: unplug a server, switch the lights, start a drill. */
export default function Palette({ close }: { close: () => void }) {
  const content = useContent();
  const router = useRouter();
  const pathname = usePathname();
  const [bodies, setBodies] = useState<Bodies>({});

  useEffect(() => {
    let gone = false;
    void fetchBodies().then((found) => !gone && setBodies(found));
    return () => {
      gone = true;
    };
  }, []);

  const open = useCallback(
    (url: string) => {
      const [path, hash] = url.split("#");
      // The router says nothing when only the part after the # changes. The browser does.
      if (path === pathname && hash) location.hash = hash;
      else router.push(url);
    },
    [pathname, router],
  );
  const commands = useCommands(open);
  const docs = useMemo(() => docsOf(content), [content]);
  const choicesFor = useCallback(
    (words: string) => {
      const choiceOf = (found: Found): Choice => {
        const Icon = ICONS[found.kind] ?? FileText;
        return {
          id: `${found.kind}${found.url}${found.title}`,
          title: found.title,
          kind: found.learning ? `${found.kind}, still learning` : found.kind,
          summary: found.piece ?? found.summary,
          icon: <Icon size={19} />,
          run: () => open(found.url),
        };
      };
      if (!words) return [...commands.filter((command) => command.first), ...content.posts.slice(0, 3).map((post) => choiceOf({ ...docs.find((doc) => doc.url === `/blog/${post.slug}/`)! }))];
      return [...wanted(commands, words).slice(0, 7), ...find(docs, words, bodies).map(choiceOf)];
    },
    [commands, docs, bodies, content.posts, open],
  );

  return (
    <Chooser
      label="Search the site, or type a command"
      placeholder="Search, or type unplug"
      choicesFor={choicesFor}
      close={close}
      nothing={(words) => (
        <>
          <span className="sign">
            <Search size={24} aria-hidden="true" />
          </span>
          <p>
            Nothing here about “{words}”.
            {hasDatabase && content.settings.site.questions_open && (
              <button type="button" onClick={() => (close(), open("/ask/#ask"))}>
                Ask me about it
              </button>
            )}
          </p>
        </>
      )}
    />
  );
}

type Command = Choice & { words: string; first?: boolean };

/** Things to do. They change with the cluster: what's unplugged can be plugged in. */
function useCommands(open: (url: string) => void): Command[] {
  const { settings, drills } = useContent();
  const { boxes, unplugged, health, toggle, plugIn, unplugAll } = useCluster();
  const night = useNight();
  const contact = settings.home.sections.some((section) => section.id === "contact" && section.visible);
  const size = 19;
  const kind = "Do it";

  const all: (Command | false)[] = [
    drills.length > 0 && {
      id: "drill", kind, first: true, title: "Page me", summary: "Starts a drill you haven't picked yourself", words: "random on call incident drill game", icon: <Bell size={size} />,
      run: () => open(`/labs/on-call/${drills[Math.floor(Math.random() * drills.length)]!.slug}/`),
    },
    health === "down"
      ? { id: "all", kind, first: true, stay: true, title: "Plug everything back in", words: "on power fix", icon: <Plug size={size} />, run: plugIn }
      : { id: "all", kind, first: true, stay: true, title: "Unplug everything", summary: "Same as the red switch on the rack.", words: "off power break", icon: <Unplug size={size} />, run: unplugAll },
    unplugged.size > 0 && health !== "down" && { id: "back", kind, first: true, stay: true, title: "Plug everything back in", words: "on power fix", icon: <Plug size={size} />, run: plugIn },
    { id: "lights", kind, first: true, stay: true, title: night ? "Turn the lights on" : "Turn the lights off", words: "dark light night day mode theme", icon: night ? <Sun size={size} /> : <Moon size={size} />, run: switchTheme },
    {
      id: "resume", kind, first: true, title: "Download the résumé", words: "cv pdf hire", icon: <Download size={size} />,
      run: () => {
        const link = document.createElement("a");
        link.href = settings.resume.file_url || local("/resume.pdf");
        link.download = `${settings.profile.name.replaceAll(" ", "-")}-Resume.pdf`;
        link.click();
      },
    },
    ...boxes.map((box): Command => {
      const off = unplugged.has(box.id);
      return { id: `box-${box.id}`, kind, stay: true, title: off ? `Plug ${box.label} back in` : `Unplug ${box.label}`, words: "on off power server box", icon: off ? <Plug size={size} /> : <Unplug size={size} />, run: () => toggle(box.id) };
    }),
    hasDatabase && settings.site.guests_open && { id: "guest", kind, title: "Deploy yourself", summary: "Put your own name in the Guests server", words: "guest join sign add me", icon: <Plus size={size} />, run: () => open("/guests/") },
    contact && { id: "hello", kind, title: "Write to me", words: "contact email message hire job say hello", icon: <MessageCircle size={size} />, run: () => open("/#contact") },
  ];
  return all.filter((command) => command !== false);
}
