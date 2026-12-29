import { shapeOf } from "./layout.ts";
import type { ClusterModel } from "./model.ts";

/** How large the pictures of the scene are taken, so pages can keep their place free. */
export const STILLS = { all: { width: 1000 }, job: { width: 640, height: 480 } } as const;

/** How wide the rack looks for its height, with what's in it now. */
export const shapeOfRack = ({ boxes, pods }: ClusterModel) => Number(shapeOf(boxes.map(({ rows }) => rows), pods.some((pod) => !pod.home)).toFixed(3));

/** The picture of the whole rack has the shape of the rack. */
export const wholeRack = (cluster: ClusterModel) => ({ ...STILLS.all, height: Math.round(STILLS.all.width / shapeOfRack(cluster)) });

/** How many dots the build takes for each of those points. */
export const DENSITY = 1.5;
/** The whole rack also comes this many dots wide, for phones. It's less than half as heavy. */
export const SMALL = 800;
