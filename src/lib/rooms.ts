// Rooms group the shop's categories for the website menu, like "Living room → Sofas, TV units…".
// A category's room comes from Category.room when set; otherwise from DEFAULT_ROOM by slug; otherwise "more".

export const ROOMS = [
  { slug: "living", name: "Living room", short: "Living" },
  { slug: "bedroom", name: "Bedroom", short: "Bedroom" },
  { slug: "dining", name: "Dining", short: "Dining" },
  { slug: "office", name: "Office & study", short: "Office" },
  { slug: "storage", name: "Storage & pooja", short: "Storage" },
  { slug: "more", name: "More", short: "More" },
] as const;

export type RoomSlug = (typeof ROOMS)[number]["slug"];

const DEFAULT_ROOM: Record<string, RoomSlug> = {
  sofas: "living",
  "cushion-sofas": "living",
  "wooden-sofas": "living",
  "corner-sofas": "living",
  chairs: "living",
  teapoys: "living",
  "side-tables": "living",
  "tv-units": "living",
  decoratives: "living",
  cots: "bedroom",
  beds: "bedroom",
  mattresses: "bedroom",
  wardrobes: "bedroom",
  beros: "bedroom",
  "dressing-tables": "bedroom",
  "dining-sets": "dining",
  "office-furniture": "office",
  "computer-tables": "office",
  "shoe-racks": "storage",
  "pooja-units": "storage",
  doors: "more",
};

export function isRoom(v: unknown): v is RoomSlug {
  return ROOMS.some((r) => r.slug === v);
}

export function roomOf(category: { slug: string; room?: string | null }): RoomSlug {
  if (isRoom(category.room)) return category.room;
  return DEFAULT_ROOM[category.slug] ?? "more";
}

export function roomName(slug: RoomSlug) {
  return ROOMS.find((r) => r.slug === slug)!.name;
}

/** Categories grouped by room, in room order; rooms without categories are left out. */
export function groupByRoom<C extends { slug: string; room?: string | null }>(categories: C[]) {
  return ROOMS.map((r) => ({ ...r, categories: categories.filter((c) => roomOf(c) === r.slug) })).filter(
    (r) => r.categories.length > 0,
  );
}
