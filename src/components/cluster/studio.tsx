"use client";

import { useEffect, useState } from "react";
import styles from "./cluster.module.css";
import { MARGIN } from "./layout";
import { colourBehind, lettering } from "./page";
import { useCluster } from "./provider";
import { ClusterScene, EVERYTHING, type Look, type Subject } from "./scene";
import { SMALL, STILLS, wholeRack } from "./sizes";

export interface Still {
  name: string;
  width: number;
  height: number;
  subject: Subject;
  /** Whether there's a small version too. */
  small?: boolean;
  /** Left free around the subject, as a share of the picture, for its shadow. */
  margin: number;
}

declare global {
  interface Window {
    /** Set once the fonts are in and pictures can be taken. */
    studio?: { stills: Still[]; take: (name: string, look: Look) => { full: string; small: string | null } };
  }
}

const webp = (canvas: HTMLCanvasElement, quality = 0.82) => canvas.toDataURL("image/webp", quality);

function shrink(from: HTMLCanvasElement, width: number): HTMLCanvasElement {
  const to = document.createElement("canvas");
  to.width = width;
  to.height = Math.round((from.height / from.width) * width);
  const pen = to.getContext("2d")!;
  pen.imageSmoothingQuality = "high";
  pen.drawImage(from, 0, 0, to.width, to.height);
  return to;
}

/** Lets the shadow run out before the picture ends. In a wide window there's room next to it, where a hard end would show. */
function soften(from: HTMLCanvasElement): HTMLCanvasElement {
  const to = document.createElement("canvas");
  Object.assign(to, { width: from.width, height: from.height });
  const pen = to.getContext("2d")!;
  pen.drawImage(from, 0, 0);
  const fade = pen.createLinearGradient(to.width * (1 - MARGIN), 0, to.width, 0);
  fade.addColorStop(0, "#000");
  fade.addColorStop(1, "transparent");
  pen.globalCompositeOperation = "destination-in";
  pen.fillStyle = fade;
  pen.fillRect(0, 0, to.width, to.height);
  return to;
}

/** Takes pictures of the scene for people whose browser can't run it, and for the moment before it starts. */
export function Studio() {
  const { boxes, pods } = useCluster();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stills: Still[] = [
      { name: "all", ...wholeRack({ boxes, pods }), small: true, subject: EVERYTHING, margin: MARGIN },
      ...boxes.map((box): Still => ({ name: `job-${box.id}`, ...STILLS.job, subject: box.id, margin: 0.06 })),
    ];

    const take = (fonts: Awaited<ReturnType<typeof lettering>>) => (name: string, look: Look) => {
      const still = stills.find((item) => item.name === name)!;
      const canvas = document.createElement("canvas");
      Object.assign(canvas.style, { position: "absolute", top: "0", left: "0", width: `${still.width}px`, height: `${still.height}px` });
      document.body.append(canvas);
      const slot = () => new DOMRect(still.width * still.margin, still.height * still.margin, still.width * (1 - 2 * still.margin), still.height * (1 - 2 * still.margin));
      const scene = new ClusterScene(canvas, slot, { boxes, pods, look, backdrop: colourBehind(document.querySelector(`[data-backdrop="${look}"]`)!), still: true, fonts });
      scene.focus(still.subject);
      scene.snapshot();
      // Has to happen before the browser gets a chance to clear the canvas. A phone's dots are so
      // close together that the small one can be a little rougher.
      const picture = still.subject === EVERYTHING ? soften(canvas) : canvas;
      const pictures = { full: webp(picture), small: still.small ? webp(shrink(picture, SMALL), 0.74) : null };
      scene.dispose();
      canvas.remove();
      return pictures;
    };

    void lettering().then((fonts) => {
      window.studio = { stills, take: take(fonts) };
      setReady(true);
    });
  }, [boxes, pods]);

  // No id here: an element called "studio" would be window.studio until the real one is ready.
  return (
    <>
      <p>{ready ? "Ready" : "Setting up"}</p>
      {/* What the scene fades into. The page is opened by day, and this class makes it night. */}
      <div className={styles.backdrop} data-backdrop="day" />
      <div className="night">
        <div className={styles.backdrop} data-backdrop="night" />
      </div>
    </>
  );
}
