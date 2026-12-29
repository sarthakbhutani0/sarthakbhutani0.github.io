/** Turns the site's content into servers and the modules that run in them. */
import { AREA_COLOURS, AREAS, guestColour, type Area } from "../../lib/areas.ts";
import type { Guest, SiteContent, Skill, SkillGroup } from "../../lib/content/schema.ts";
import { LEARNERS, roomIn, rowsFor, startsWith } from "./layout.ts";

/** The server visitors can add themselves to. Every other one is a job and goes by its id. */
export const GUESTS = "guests";
/** Older jobs than these stay in the list, but there's no room for them in the rack. */
const MOST_JOBS = 7;

export interface ClusterBox {
  id: string;
  label: string;
  rows: number;
  /** For its plug and its cable. */
  color: string;
  /** Decides what's inside when it's pulled out. */
  area: Area | null;
  tape?: string;
}

export interface ClusterPod {
  id: string;
  /** Null for something still being learnt: no server has a bay for it yet. */
  home: string | null;
  color: string;
  learning?: boolean;
  /** Printed on the module. */
  name: string;
  /** What the label says when it's pointed at. */
  says: string;
}

export interface ClusterModel {
  boxes: ClusterBox[];
  pods: ClusterPod[];
}

const guestPod = (guest: Pick<Guest, "id" | "name" | "message" | "colour">): ClusterPod => ({
  id: guest.id, home: GUESTS, color: guestColour(guest.colour), name: guest.name, says: guest.message,
});

/** The same id everywhere, so pressing a skill in a list can make its module slide out. */
export const podId = (group: SkillGroup, skill: Skill) => `${group.id}/${skill.name}`;

const podOf = (group: SkillGroup, skill: Skill, home: string | null): ClusterPod => ({
  id: podId(group, skill), home, color: AREA_COLOURS[group.area], learning: skill.level === "learning", name: skill.name, says: skill.note,
});

/** One from each list, then a second from each, and so on. */
function takeTurns<T>(lists: T[][]): T[] {
  const longest = Math.max(0, ...lists.map((list) => list.length));
  return Array.from({ length: longest }, (_, i) => lists.flatMap((list) => (i < list.length ? [list[i]!] : []))).flat();
}

/** Every second one from the job's own area and the rest from all the others, so a few bays show what the job was and how wide it was. */
function mix<T>(own: T[], others: T[]): T[] {
  const both = Math.min(own.length, others.length);
  return [...takeTurns([own.slice(0, both), others.slice(0, both)]), ...own.slice(both), ...others.slice(both)];
}

export function clusterOf(content: SiteContent, own: Guest | null = null): ClusterModel {
  // In the order they're told on the page, so the camera only ever moves down while somebody scrolls.
  const newest = new Set([...content.experience].sort((a, b) => b.started_on.localeCompare(a.started_on)).slice(0, MOST_JOBS));
  const jobs: ClusterBox[] = content.experience
    .filter((job) => newest.has(job))
    .map((job) => ({
      id: job.id, label: job.label, rows: rowsFor(job.started_on, job.ended_on, content.as_of), color: AREA_COLOURS[job.area], area: job.area, tape: job.tape || undefined,
    }));
  const guests: ClusterBox = { id: GUESTS, label: "Guests", rows: 1, color: "#e9edf5", area: null, tape: "YOU?" };
  const boxes = content.settings.site.guests_open || content.guests.length > 0 ? [...jobs, guests] : jobs;

  /** Never more than the others have free bays for, so that any one server can fail. */
  const most = (box: ClusterBox) => {
    const elsewhere = boxes.filter((other) => other !== box).reduce((sum, { rows, area }) => sum + roomIn(rows) - (area ? startsWith(rows) : 0), 0);
    return Math.min(startsWith(box.rows), Math.max(box.rows, elsewhere));
  };
  const from = (area: Area, home: string | null) =>
    takeTurns(
      content.skill_groups
        .filter((group) => group.area === area)
        .map((group) => group.skills.filter((skill) => (home ? skill.box === home && skill.level !== "learning" : skill.level === "learning")).map((skill) => podOf(group, skill, home))),
    );
  const pods = [
    ...jobs.flatMap((box) => {
      const others = AREAS.filter((area) => area !== box.area).map((area) => from(area, box.id));
      return mix(from(box.area!, box.id), takeTurns(others)).slice(0, most(box));
    }),
    ...takeTurns(AREAS.map((area) => from(area, null))).slice(0, LEARNERS),
  ];

  if (boxes.includes(guests)) {
    const shown = own && !content.guests.some((guest) => guest.id === own.id) ? [own, ...content.guests] : content.guests;
    pods.push(...shown.slice(0, roomIn(guests.rows)).map(guestPod));
  }
  return { boxes, pods };
}

export const hostsOf = (boxes: ClusterBox[]) => boxes.map(({ id, rows }) => ({ id, room: roomIn(rows) }));
