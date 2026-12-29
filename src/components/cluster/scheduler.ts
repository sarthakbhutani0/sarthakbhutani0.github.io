/**
 * Decides where every module runs. The same job Kubernetes' scheduler does when a machine dies:
 * whatever was running on it moves to the machines that still have room.
 */

export interface Placement {
  /** The server it sits in, and the bay. */
  box: string;
  seat: number;
  /** False when that server has no power, and no other one has room. */
  runs: boolean;
}

export interface Tenant {
  id: string;
  /** The server it belongs to and goes back to. */
  home: string;
}

export interface Host {
  id: string;
  /** How many modules fit. */
  room: number;
}

export function schedule(pods: Tenant[], boxes: Host[], unplugged: ReadonlySet<string>, now: ReadonlyMap<string, Placement> = new Map()): Map<string, Placement> {
  const seats = new Map(boxes.map((box) => [box.id, Array<string | null>(box.room).fill(null)]));
  const up = boxes.filter((box) => !unplugged.has(box.id));
  const result = new Map<string, Placement>();

  const sit = (pod: Tenant, box: string, wanted?: number): boolean => {
    const row = seats.get(box);
    if (!row) return false;
    const seat = wanted !== undefined && row[wanted] === null ? wanted : row.indexOf(null);
    if (seat === -1) return false;
    row[seat] = pod.id;
    result.set(pod.id, { box, seat, runs: !unplugged.has(box) });
    return true;
  };

  // Modules whose own server is up go there first. Anyone borrowing a bay has to give it back.
  for (const pod of pods) {
    const current = now.get(pod.id);
    if (!unplugged.has(pod.home)) sit(pod, pod.home, current?.box === pod.home ? current.seat : undefined);
  }
  // One that already runs somewhere else stays put: moving it again would help nobody.
  for (const pod of pods) {
    const current = now.get(pod.id);
    if (!result.has(pod.id) && current && !unplugged.has(current.box) && seats.get(current.box)?.[current.seat] === null) sit(pod, current.box, current.seat);
  }
  // Everything else goes to the emptiest server.
  const free = (box: string) => seats.get(box)!.filter((seat) => seat === null).length;
  const stuck: Tenant[] = [];
  for (const pod of pods) {
    if (result.has(pod.id)) continue;
    const roomiest = up.reduce<string | null>((best, { id }) => (free(id) > (best ? free(best) : 0) ? id : best), null);
    if (!roomiest || !sit(pod, roomiest)) stuck.push(pod);
  }
  // Nowhere to go. Those stay in the dead server they're in, and wait for the power to come back.
  for (const pod of stuck) {
    const current = now.get(pod.id);
    if (current && unplugged.has(current.box) && seats.get(current.box)?.[current.seat] === null) sit(pod, current.box, current.seat);
    else sit(pod, pod.home);
  }
  return result;
}

/** How many have no server to run on, whatever happened before. */
export const homeless = (pods: number, boxes: Host[], unplugged: ReadonlySet<string>) =>
  Math.max(0, pods - boxes.reduce((sum, { id, room }) => sum + (unplugged.has(id) ? 0 : room), 0));

export type Health = "ok" | "warn" | "down";

export const healthOf = (boxes: number, unplugged: number): Health => (unplugged === 0 ? "ok" : unplugged < boxes ? "warn" : "down");
