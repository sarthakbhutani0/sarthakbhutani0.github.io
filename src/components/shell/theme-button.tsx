"use client";

import { useCluster } from "@/components/cluster/provider";
import { Moon, Sun } from "@/components/icons";
import styles from "./shell.module.css";
import { switchTheme, useNight } from "./theme";

/** The light switch. When every server is unplugged there's no light to switch, so then it brings the power back. */
export function ThemeButton() {
  const { health, plugIn } = useCluster();
  const night = useNight();
  const out = health === "down";
  return (
    <button type="button" className={styles.icon} onClick={out ? plugIn : switchTheme} aria-label={out ? "Plug everything back in" : night ? "Turn the lights on" : "Turn the lights off"}>
      {out || night ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}
    </button>
  );
}
