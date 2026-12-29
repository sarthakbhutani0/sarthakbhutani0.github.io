"use client";

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, LogOut, Menu, Moon, Search, Sun, X } from "@/components/icons";
import { useSearchKeys } from "@/components/search/search";
import { switchTheme, useNight } from "@/components/shell/theme";
import type { Release } from "@/lib/release";
import { local } from "@/lib/site";
import { AccountSettings } from "./account";
import styles from "./admin.module.css";
import { AlertSettings } from "./alerts";
import { BackupSettings } from "./backup";
import { collectionAt, collections, settingsScreens, type CollectionName } from "./collections";
import { db } from "./db";
import { ConfirmProvider, useConfirm } from "./dialog";
import { forgetAllKept } from "./draft";
import { useIdle } from "./idle";
import { MediaScreen } from "./media";
import { Overview } from "./overview";
import { GuestsScreen, MessagesScreen, peopleWaiting } from "./people";
import { PublishingSettings } from "./publishing";
import { leave, onLeaving, useRoute } from "./router";
import { Light, Screen, ViewLink } from "./screen";
import { EntryScreen, ListScreen, SettingsForm, SettingsScreenView } from "./screens";
import { Door, Gate, usePhase } from "./sign-in";
import { StoreProvider, useStore } from "./store";
import { VisitorsScreen } from "./visitors";

const Finder = lazy(() => import("./finder"));

const many = (name: CollectionName) => {
  const { path, many: label } = collections.find((c) => c.name === name)!;
  return { path, label };
};

const NAV = [
  { title: "", items: [{ path: "", label: "Overview" }, { path: "visitors", label: "Visitors" }] },
  { title: "People", items: [{ path: "messages", label: "Messages" }, many("questions"), { path: "guests", label: "Guests" }] },
  { title: "Write", items: [many("posts"), many("pages"), many("drills"), many("resources"), { path: "media", label: "Media" }] },
  {
    title: "About you",
    items: [{ path: "home", label: "Home page" }, many("experience"), many("projects"), many("skill_groups"), many("certifications"), many("education"), { path: "areas", label: "Areas" }, { path: "resume", label: "Résumé" }],
  },
];

const SETTINGS = [
  { path: "profile", label: "Profile" },
  { path: "site", label: "Site" },
  { path: "alerts", label: "Phone alerts" },
  { path: "sign-in", label: "Sign-in" },
  { path: "rebuilding", label: "Rebuilding" },
  { path: "backup", label: "Backup" },
];

const PLACES = [...NAV.flatMap(({ items }) => items), ...SETTINGS.map(({ path, label }) => ({ path: `settings/${path}`, label }))];

export function AdminApp({ release }: { release: Release }) {
  const [phase, retry] = usePhase();
  const [entered, setEntered] = useState(false);
  if (phase === "ready" && !entered) setEntered(true);

  // When a sign-in runs out, the screens go away and everything they had loaded with them. Behind
  // the form it could still be read. What was being typed is kept, and offered again afterwards.
  if (phase !== "ready") return <Gate phase={phase} retry={retry} returning={entered} />;
  return (
    <ConfirmProvider>
      <StoreProvider waiting={<Door busy>Loading your content</Door>}>
        <Workspace repository={release.repository} />
      </StoreProvider>
    </ConfirmProvider>
  );
}

const signOut = () => {
  forgetAllKept();
  void db().auth.signOut({ scope: "local" }).then(() => location.reload());
};

function Workspace({ repository }: { repository: string }) {
  const { path, visit } = useRoute();
  const store = useStore();
  const confirm = useConfirm();
  const night = useNight();
  const main = useRef<HTMLElement>(null);
  const [menu, setMenu] = useState({ open: false, visit });
  const [finding, setFinding] = useState(false);
  // Going somewhere closes the menu.
  const open = menu.open && menu.visit === visit;
  const here = path[0] ?? "";
  const people = useMemo(() => peopleWaiting(store), [store]);
  const badges: Record<string, number> = {
    messages: people.filter((person) => person.kind === "message").length,
    questions: people.filter((person) => person.kind === "question").length,
    guests: people.filter((person) => person.kind === "guest").length,
  };

  useSearchKeys(setFinding);
  useIdle(useCallback(() => void db().auth.signOut({ scope: "local" }), []));

  useEffect(() => {
    onLeaving((goOn) => {
      void confirm({ title: "Leave without saving?", text: "Your latest changes on this screen will be lost.", yes: "Leave", no: "Stay here" }).then((yes) => yes && goOn());
    });
  }, [confirm]);

  useEffect(() => {
    const heading = main.current?.querySelector("h1");
    document.title = `${heading?.textContent ?? "Admin"} | Admin`;
    if (visit === 0) return;
    window.scrollTo({ top: 0, behavior: "instant" });
    heading?.focus({ preventScroll: true });
  }, [visit]);

  return (
    <div className={styles.shell} data-open={open || undefined}>
      <a href="#main" className="skip" onClick={(event) => (event.preventDefault(), main.current?.focus())}>
        Skip to content
      </a>
      <header className={`${styles.rail} night`}>
        <div className={styles.brand}>
          <a href="#/">
            <b>{String(store.settings.profile.value.name)}</b>
            <span className={styles.status}>
              <Light busy={people.length > 0} />
              {people.length > 0 ? `${people.length} waiting` : "All quiet"}
            </span>
            <span className="visually-hidden">Overview</span>
          </a>
          <button type="button" className={styles.menu} aria-expanded={open} onClick={() => setMenu({ open: !open, visit })}>
            {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
            Menu
          </button>
        </div>
        <button type="button" className={styles.find} onClick={() => setFinding(true)}>
          <Search size={18} aria-hidden="true" />
          <span>Find anything</span>
          <kbd aria-hidden="true">Ctrl K</kbd>
        </button>
        <nav aria-label="Admin" className={styles.nav}>
          {NAV.map(({ title, items }, index) => (
            <div key={index}>
              {title && <h2>{title}</h2>}
              <ul>
                {items.map((item) => (
                  <li key={item.path}>
                    <a href={`#/${item.path}`} aria-current={here === item.path ? "page" : undefined}>
                      {item.label}
                      {(badges[item.path] ?? 0) > 0 && (
                        <span className={styles.badge}>
                          <Light busy />
                          {badges[item.path]}
                          <span className="visually-hidden"> waiting</span>
                        </span>
                      )}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className={styles.foot}>
          <a href="#/settings" aria-current={here === "settings" ? "page" : undefined}>
            Settings
          </a>
          <a href={local("/")} target="_blank" rel="noopener">
            Your site
            <ArrowUpRight size={17} aria-hidden="true" />
          </a>
          <button type="button" className={styles.icon} onClick={switchTheme} aria-label={night ? "Turn the lights on" : "Turn the lights off"} title={night ? "Turn the lights on" : "Turn the lights off"}>
            {night ? <Sun size={19} aria-hidden="true" /> : <Moon size={19} aria-hidden="true" />}
          </button>
          <button type="button" className={styles.icon} onClick={() => leave(signOut)} aria-label="Sign out" title="Sign out">
            <LogOut size={19} aria-hidden="true" />
          </button>
        </div>
      </header>
      <main id="main" ref={main} tabIndex={-1} className={styles.main} key={visit}>
        <Page path={path} repository={repository} />
      </main>
      {finding && (
        <Suspense>
          <Finder places={PLACES} signOut={signOut} close={() => setFinding(false)} />
        </Suspense>
      )}
    </div>
  );
}

function Page({ path: [first = "", second], repository }: { path: string[]; repository: string }): ReactNode {
  const collection = collectionAt(first);
  if (collection) return second ? <EntryScreen collection={collection} id={second} /> : <ListScreen collection={collection} />;
  const setting = first === "settings" && SETTINGS.find((item) => item.path === (second ?? SETTINGS[0]!.path));
  if (setting) return <SettingsPage part={setting.path} title={setting.label} repository={repository} />;
  switch (first) {
    case "":
      return <Overview repository={repository} />;
    case "visitors":
      return <VisitorsScreen />;
    case "messages":
      return <MessagesScreen open={second} />;
    case "guests":
      return <GuestsScreen />;
    case "media":
      return <MediaScreen />;
    case "home":
    case "areas":
    case "resume":
      return <SettingsScreenView name={first} />;
    default:
      return (
        <Screen title="Nothing runs at this address." art={{ name: "Lost", area: "observability" }}>
          <p>
            <a href="#/">Go to the overview</a>
          </p>
        </Screen>
      );
  }
}

const PARTS: Record<string, { intro: string; body: (repository: string) => ReactNode }> = {
  alerts: { intro: "Know about it when somebody writes in.", body: () => <AlertSettings /> },
  "sign-in": { intro: "Who gets in here, and how.", body: () => <AccountSettings /> },
  rebuilding: { intro: "Visitors see your changes at once. Search engines and link previews need the pages to be built again.", body: (repository) => <PublishingSettings repository={repository} /> },
  backup: { intro: "Everything you've written, in one file.", body: () => <BackupSettings /> },
};

function SettingsPage({ part, title, repository }: { part: string; title: string; repository: string }) {
  const own = part in PARTS ? null : settingsScreens[part];
  const known = own ?? PARTS[part];
  return (
    <Screen
      title={title}
      intro={known?.intro}
      art={{ name: title, area: own?.area ?? "networking" }}
      actions={own?.address && <ViewLink path={own.address} />}
      above={
        <nav aria-label="Settings" className={styles.pills}>
          {SETTINGS.map((item) => (
            <a key={item.path} href={`#/settings/${item.path}`} aria-current={item.path === part ? "page" : undefined}>
              {item.label}
            </a>
          ))}
        </nav>
      }
    >
      {own ? <SettingsForm name={part} /> : PARTS[part]?.body(repository)}
    </Screen>
  );
}
