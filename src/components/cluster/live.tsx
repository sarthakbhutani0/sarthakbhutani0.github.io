"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useNight } from "@/components/shell/theme";
import { LESS_MOTION, useMedia } from "@/components/use-media";
import { decided, hasGraphicsCard, keepPhoto } from "./able";
import styles from "./cluster.module.css";
import { colourBehind, lettering } from "./page";
import { useCluster } from "./provider";
import type { ClusterScene, Pointed, Subject } from "./scene";

interface Props {
  /** The empty place in the layout where the scene should appear. */
  slot: () => DOMRect;
  /** What's behind the canvas. */
  backdrop: React.RefObject<HTMLElement | null>;
  subject: Subject;
  onLive: (live: boolean) => void;
  /** Hands over a function that makes one module slide out. */
  cheerRef: React.RefObject<((pod: string) => void) | null>;
}

/** The moving version of the cluster. Its code is large, so it is fetched once the page is ready. */
export function LiveCluster(props: Props) {
  const still = useMedia(LESS_MOTION);
  const { boxes, pods } = useCluster();
  const model = useMemo(() => JSON.stringify([boxes, pods]), [boxes, pods]);
  if (still === null) return null;
  // A different cast is a different scene, on a canvas of its own.
  return <Stage key={`${still}${model}`} still={still} {...props} />;
}

function Stage({ slot, backdrop, subject, onLive, cheerRef, still }: Props & { still: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<ClusterScene | null>(null);
  const [pointed, setPointed] = useState<(Pointed & { width: number }) | null>(null);
  const cluster = useCluster();
  // With everything unplugged the page is dark at any hour.
  const night = useNight() || cluster.health === "down";
  const latest = useRef({ cluster, night, slot, subject });
  useEffect(() => void (latest.current = { cluster, night, slot, subject }));

  useEffect(() => {
    let gone = false;
    let made: ClusterScene | null = null;
    const start = async () => {
      const verdict = decided();
      if (verdict === "photo" || (verdict !== "live" && !hasGraphicsCard())) return;
      try {
        const [{ ClusterScene: Scene }, fonts] = await Promise.all([import("./scene"), lettering()]);
        if (gone || !canvas.current || !backdrop.current) return;
        const { cluster: now } = latest.current;
        made = new Scene(canvas.current, () => latest.current.slot(), {
          boxes: now.boxes, pods: now.pods, look: latest.current.night ? "night" : "day", backdrop: colourBehind(backdrop.current), still, fonts,
          patient: verdict === "live",
          onPoint: (thing) => setPointed(thing && { ...thing, width: canvas.current!.clientWidth }),
          onPick: (kind, id) => {
            const { health, toggle, plugIn, unplugAll } = latest.current.cluster;
            if (kind === "box") toggle(id);
            if (kind === "main") (health === "down" ? plugIn : unplugAll)();
          },
          onLost: (tooSlow) => {
            if (tooSlow) keepPhoto();
            setScene(null);
            onLive(false);
            made?.dispose();
            made = null;
          },
        });
        await made.ready;
        if (gone || !made) return;
        // Somebody may have scrolled in the meantime, or followed a link straight to one job.
        made.focus(latest.current.subject, true);
        setScene(made);
        onLive(true);
      } catch (error) {
        // No WebGL here. The picture stays, and every button on the page still works.
        if (process.env.NODE_ENV === "development") console.error(error);
      }
    };
    const idle = "requestIdleCallback" in window ? requestIdleCallback(start, { timeout: 1200 }) : null;
    const timer = idle === null ? setTimeout(start, 200) : undefined;
    return () => {
      gone = true;
      if (idle !== null) cancelIdleCallback(idle);
      clearTimeout(timer);
      made?.dispose();
      onLive(false);
    };
  }, [still, onLive, backdrop]);

  useEffect(() => scene?.setUnplugged(cluster.unplugged), [scene, cluster.unplugged]);
  useEffect(() => {
    if (!scene) return;
    scene.setLook(night ? "night" : "day", colourBehind(backdrop.current!));
    // The colour behind changes with every server that's unplugged and with every job, and takes half a second to do so.
    const until = performance.now() + 700;
    let frame = requestAnimationFrame(function follow(now) {
      // Somebody who goes to another page takes it along before this has been told to stop.
      if (!backdrop.current) return;
      scene.setBackdrop(colourBehind(backdrop.current));
      if (now < until) frame = requestAnimationFrame(follow);
    });
    return () => cancelAnimationFrame(frame);
  }, [scene, night, cluster.unplugged, subject, backdrop]);
  useEffect(() => scene?.focus(subject), [scene, subject]);
  useEffect(() => {
    cheerRef.current = scene && ((pod) => scene.cheer(pod));
    return () => void (cheerRef.current = null);
  }, [scene, cheerRef]);

  return (
    <>
      <canvas ref={canvas} className={styles.canvas} data-live={scene ? "" : undefined} />
      {pointed && <Bubble pointed={pointed} width={pointed.width} />}
    </>
  );
}

function Bubble({ pointed, width }: { pointed: Pointed; width: number }) {
  const { boxes, pods, unplugged, health } = useCluster();
  const box = boxes.find((item) => item.id === pointed.id);
  const pod = pods.find((item) => item.id === pointed.id);
  const [name, says] = {
    main: ["Main switch", health === "down" ? "Press to switch everything back on" : "Press to switch everything off"],
    box: [box?.label, box && unplugged.has(box.id) ? "Press to plug it back in" : "Press to unplug it"],
    pod: [pod?.name, pod?.says],
  }[pointed.kind];
  if (!name) return null;
  const half = 130;
  const x = Math.min(Math.max(pointed.x, half), Math.max(half, width - half));
  const place = { "--x": `${x}px`, "--tip": `${pointed.x - x}px`, "--above": `${pointed.above}px`, "--below": `${pointed.below}px` } as React.CSSProperties;
  // The header would cover whatever sticks out at the top.
  const fits = (bubble: HTMLElement | null) => void bubble?.toggleAttribute("data-below", pointed.above < bubble.offsetHeight + 16);
  return (
    <p ref={fits} className={styles.bubble} style={place}>
      <b>{name}</b>
      {says && <span>{says}</span>}
    </p>
  );
}
