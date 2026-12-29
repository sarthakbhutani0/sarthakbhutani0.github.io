"use client";

import type { SyntheticEvent } from "react";
import { local } from "@/lib/site";
import styles from "./cluster.module.css";
import { useCluster } from "./provider";
import { DENSITY, SMALL, STILLS, wholeRack } from "./sizes";

const hide = (event: SyntheticEvent<HTMLImageElement>) => void (event.currentTarget.hidden = true);
/** The browser may have given up on it before React was there to hear about it. */
const check = (image: HTMLImageElement | null) => {
  if (image?.complete && image.currentSrc && image.naturalWidth === 0) image.hidden = true;
};

/**
 * The large picture in two sizes, for the browser to pick from. A phone is told the place is
 * smaller than it is. It has three dots for every point, and nobody can see the third.
 */
const sources = (look: "day" | "night") => ({
  srcSet: `${local(`/stills/all-${look}-small.webp`)} ${SMALL}w, ${local(`/stills/all-${look}.webp`)} ${STILLS.all.width * DENSITY}w`,
  sizes: "(max-width: 860px) 260px, 56vw",
});

/**
 * A picture of the 3D scene, taken by scripts/finish.ts at the end of the build. It stands in
 * until the live scene has loaded, and for good where that can't run. The hidden one of the
 * two is never downloaded. Something added since the last build has no picture yet.
 */
export function Still({ name, className }: { name: "all" | `job-${string}`; className?: string }) {
  const cluster = useCluster();
  return (["day", "night"] as const).map((look) => (
    <span key={look} className={`${styles.still} ${styles[look]} ${className ?? ""}`}>
      <img
        src={local(`/stills/${name}-${look}.webp`)}
        {...(name === "all" ? { ...wholeRack(cluster), ...sources(look) } : STILLS.job)}
        alt="" loading="lazy" decoding="async" ref={check} onError={hide}
      />
    </span>
  ));
}

/**
 * The picture at the top of the home page is the largest thing on it. This tells the browser
 * about it in the first few lines of the page, so it doesn't have to work out the layout first.
 */
export function StillAhead() {
  return (["day", "night"] as const).map((look) => {
    const { srcSet, sizes } = sources(look);
    const when = `(prefers-color-scheme: ${look === "day" ? "light" : "dark"})`;
    return <link key={look} rel="preload" as="image" fetchPriority="high" href={local(`/stills/all-${look}.webp`)} imageSrcSet={srcSet} imageSizes={sizes} media={when} />;
  });
}
