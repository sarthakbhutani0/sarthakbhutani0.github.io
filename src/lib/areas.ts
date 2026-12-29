/**
 * The six kinds of work on this site. Each one has a colour, for its modules, cables and small
 * marks. It never has to be told apart by colour alone: what something belongs to is always
 * written next to it. The names and descriptions are content, so they're edited in the admin.
 */
export const AREAS = ["infrastructure", "ai", "low-latency", "networking", "security", "observability"] as const;
export type Area = (typeof AREAS)[number];

export const AREA_COLOURS: Record<Area, string> = {
  infrastructure: "#2563eb",
  ai: "#0d9488",
  "low-latency": "#ea7317",
  networking: "#38a3dc",
  security: "#7c5ce0",
  observability: "#dba10b",
};

/** What a guest's module can look like: the colour of any area, or none of them. */
export const GUEST_COLOURS = [...AREAS, "graphite"] as const;
export type GuestColour = (typeof GUEST_COLOURS)[number];
export const guestColour = (colour: GuestColour) => (colour === "graphite" ? "#3a4252" : AREA_COLOURS[colour]);
