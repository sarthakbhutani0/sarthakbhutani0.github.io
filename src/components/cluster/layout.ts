/** Where everything is in the rack. Plain numbers, so it can be tested without a screen. */

/** One row of a server, in scene units. A real one is 19 inches wide and 1.75 high, and this is close to it. */
export const ROW = { width: 5.6, height: 0.44, depth: 3 } as const;
/** Bays in one row. Each holds one module. */
export const BAYS = 4;
export const MODULE = { width: 0.98, height: 0.35, depth: 0.62 } as const;
/** The left end of a server, with its name and its lights, and the right end, where the cable goes in. */
export const EAR = { left: 1.14, right: 0.2 } as const;
/** Between one server and the next, and between the lowest one and the floor. */
const GAP = 0.035;
const BASE = 0.34;
/** The strip with the plugs, on the right side of the rack. */
export const STRIP = { x: ROW.width / 2 + 0.72, z: -0.12, width: 0.4 } as const;

export interface Spot {
  x: number;
  y: number;
  z: number;
}

/** One row for every year and a half, at most three, so that every name in the rack stays readable. */
export function rowsFor(startedOn: string, endedOn: string | null, today: string): number {
  const years = (Date.parse(endedOn ?? today) - Date.parse(startedOn)) / (365.25 * 24 * 3600 * 1000);
  return Math.min(3, Math.max(1, Math.ceil(years / 1.5)));
}

/** How many modules fit into a server, and how many it starts with at most. A quarter stays free for the day another server fails. */
export const roomIn = (rows: number) => rows * BAYS;
export const startsWith = (rows: number) => rows * (BAYS - 1);

export const heightOf = (rows: number) => rows * ROW.height;

/** The bottom edge of every server. The first one is at the top of the rack. */
export function stack(rows: number[]): number[] {
  let y = BASE;
  return rows
    .toReversed()
    .map((count) => {
      const bottom = y;
      y += heightOf(count) + GAP;
      return bottom;
    })
    .toReversed();
}

/** The underside of the lid of the rack. */
export const topOf = (rows: number[]) => BASE + rows.reduce((sum, count) => sum + heightOf(count) + GAP, 0);

/**
 * The middle of a bay, measured from the lower middle of its server. The last one of every row
 * fills up last. So the free ones sit below each other, behind the cables, where a name would be hard to read.
 */
export function bay(rows: number, index: number): { x: number; y: number } {
  const pitch = (ROW.width - EAR.left - EAR.right) / BAYS;
  const spare = index - startsWith(rows);
  const [row, column] = spare >= 0 ? [spare, BAYS - 1] : [Math.floor(index / (BAYS - 1)), index % (BAYS - 1)];
  return {
    x: -ROW.width / 2 + EAR.left + (column + 0.5) * pitch,
    y: (rows - row - 0.5) * ROW.height,
  };
}

/** How many modules wait on top of the rack: things still being learnt, which no job has a bay for yet. */
export const LEARNERS = 5;
export const shelfSpot = (index: number, top: number): Spot => ({ x: (index - (LEARNERS - 1) / 2) * (MODULE.width + 0.09), y: top + 0.12 + MODULE.height / 2, z: -0.5 - (index % 2) * 0.09 });

/** From where the camera looks at the whole rack, and how many degrees it sees from top to bottom. The rack looks towards the words on its left, so the camera stands to the right of it. */
export const CAMERA = { x: 0.34, y: 0.13, z: 1, angle: 24 } as const;
/** Left free around the rack in its photo, as a share of the photo. Its shadow needs the room. */
export const MARGIN = 0.0763;

/** All eight corners of a block. */
export const block = (left: number, right: number, low: number, high: number, back: number, front: number): Spot[] =>
  [left, right].flatMap((x) => [low, high].flatMap((y) => [back, front].map((z) => ({ x, y, z }))));

/** The points that have to be in a picture of the whole rack: the rack with what waits on top of it, and the strip with the plugs. */
export function outline(top: number, waiting: boolean): Spot[] {
  const half = ROW.width / 2;
  return [...block(-half - 0.25, half + 0.3, 0, top + (waiting ? 0.5 : 0.12), -ROW.depth, 0.1), ...block(half, STRIP.x + 0.35, 0.1, top + 0.6, STRIP.z, 0.5)];
}

/**
 * How wide the whole rack looks for its height. Its photo gets the same shape, so whatever is in
 * the rack, the live scene comes out the same size and takes the photo's place without a jump.
 */
export function shapeOf(rows: number[], waiting: boolean): number {
  const points = outline(topOf(rows), waiting);
  const mean = (axis: "x" | "y" | "z") => points.reduce((sum, point) => sum + point[axis], 0) / points.length;
  const middle = { x: mean("x"), y: mean("y"), z: mean("z") };
  const dot = (a: Spot, b: Spot) => a.x * b.x + a.y * b.y + a.z * b.z;
  const length = Math.hypot(CAMERA.x, CAMERA.y, CAMERA.z);
  // The way back to the camera, and what's right and up from there.
  const back = { x: CAMERA.x / length, y: CAMERA.y / length, z: CAMERA.z / length };
  const flat = Math.hypot(back.x, back.z);
  const right = { x: back.z / flat, y: 0, z: -back.x / flat };
  const up = { x: -back.y * right.z, y: back.z * right.x - back.x * right.z, z: -back.y * right.x };
  let [distance, shape] = [18, 1];
  for (let i = 0; i < 6; i++) {
    const seen = points.map((point) => {
      const away = { x: point.x - middle.x, y: point.y - middle.y, z: point.z - middle.z };
      const depth = distance - dot(away, back);
      return { x: dot(away, right) / depth, y: dot(away, up) / depth };
    });
    const span = (axis: "x" | "y") => Math.max(...seen.map((point) => point[axis])) - Math.min(...seen.map((point) => point[axis]));
    shape = span("x") / span("y");
    distance *= span("y") / (2 * Math.tan((CAMERA.angle * Math.PI) / 360) * (1 - 2 * MARGIN));
  }
  return shape;
}
