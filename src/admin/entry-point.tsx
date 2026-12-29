"use client";

import dynamic from "next/dynamic";
import { hasDatabase } from "@/lib/api";
import type { Release } from "@/lib/release";
import { local } from "@/lib/site";
import styles from "./admin.module.css";

/**
 * Another site could show the admin in an invisible frame and have the owner press things without
 * knowing. The header that forbids that can't be sent from GitHub Pages, so the admin looks for itself.
 */
function Framed() {
  return (
    <main className={styles.gate}>
      <div className={styles.card}>
        <h1>Not in here</h1>
        <p>Some other page is showing this one inside itself. That can be a trick to make you press things, so nothing opens here.</p>
        <a className="button" href={local("/admin/")} target="_top">
          Open it by itself
        </a>
      </div>
    </main>
  );
}

// Loaded only here, so visitors never download the admin.
const AdminApp = dynamic<{ release: Release }>(() => (window.top === window.self ? import("./app").then((module) => module.AdminApp) : Promise.resolve(Framed)), {
  ssr: false,
  loading: () => <div className={styles.gate} />,
});

export function Admin({ release }: { release: Release }) {
  if (hasDatabase) return <AdminApp release={release} />;
  return (
    <main className={styles.gate}>
      <div className={styles.card}>
        <h1>The admin needs a database</h1>
        <p>The site is running from the starter content in the repository. Follow “Connect the database” in the README, and this page becomes your way in.</p>
      </div>
    </main>
  );
}
