import { PARTNERS } from "../data/partners";

export type GallerySort = "recent" | "added_desc" | "added_asc" | "stack";

export type AdminSort = "ai" | "votes" | "recent" | "added_desc" | "added_asc" | "stack";

export type StackOption = {
  id: string;
  name: string;
  count: number;
};

export const GALLERY_SORT_OPTIONS: ReadonlyArray<{ value: GallerySort; label: string }> = [
  { value: "recent", label: "Most recent" },
  { value: "added_desc", label: "Date added (newest)" },
  { value: "added_asc", label: "Date added (oldest)" },
  { value: "stack", label: "Stack used" },
];

export const ADMIN_SORT_OPTIONS: ReadonlyArray<{ value: AdminSort; label: string }> = [
  { value: "ai", label: "AI score" },
  { value: "votes", label: "Judge votes" },
  { value: "recent", label: "Most recent" },
  { value: "added_desc", label: "Date added (newest)" },
  { value: "added_asc", label: "Date added (oldest)" },
  { value: "stack", label: "Stack used" },
];

const PARTNER_BY_ID = new Map(PARTNERS.map((partner) => [partner.id, partner.name]));

export function isGallerySort(value: string | null): value is GallerySort {
  return value === "recent" || value === "added_desc" || value === "added_asc" || value === "stack";
}

export function isKnownStackId(value: string | null): value is string {
  return value !== null && PARTNER_BY_ID.has(value);
}

export function stackNameById(id: string): string | null {
  return PARTNER_BY_ID.get(id) ?? null;
}

export function matchesStack(stack: ReadonlyArray<string>, stackId: string): boolean {
  return !stackId || stack.includes(stackId);
}

/**
 * Counts how many entries use each known partner in a week.
 * Sorted alphabetically by partner name so dropdowns scan fast.
 */
export function stackOptionsFor(
  rows: ReadonlyArray<{ stack: ReadonlyArray<string> }>,
): Array<StackOption> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const seen = new Set<string>();
    for (const id of row.stack) {
      if (!PARTNER_BY_ID.has(id) || seen.has(id)) continue;
      seen.add(id);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  const options: Array<StackOption> = [];
  for (const [id, count] of counts) {
    const name = PARTNER_BY_ID.get(id);
    if (name) options.push({ id, name, count });
  }
  return options.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Partner names for sorting by stack. Convex is required on every entry, so sorting
 * leads with the other partners in alphabetical order and groups matching stacks together.
 */
export function stackSortKey(stack: ReadonlyArray<string>): string {
  const names: Array<string> = [];
  let hasConvex = false;
  for (const id of stack) {
    const name = PARTNER_BY_ID.get(id);
    if (!name) continue;
    if (id === "convex") {
      hasConvex = true;
    } else if (!names.includes(name)) {
      names.push(name);
    }
  }
  if (names.length > 0) {
    return `0:${names.sort((a, b) => a.localeCompare(b)).join(", ").toLowerCase()}`;
  }
  // Entries with only Convex sort after multi-partner stacks; empty stacks sort last.
  return hasConvex ? "1:convex" : "2:";
}

/** Non-Convex partner names for compact list summaries when sorted by stack. */
export function partnerStackSummary(stack: ReadonlyArray<string>): string {
  const names = PARTNERS.filter((p) => p.id !== "convex" && stack.includes(p.id)).map((p) => p.name);
  if (names.length > 0) return names.join(", ");
  return stack.includes("convex") ? "Convex" : "No stack listed";
}

interface SortableEntry {
  title: string;
  stack: ReadonlyArray<string>;
  createdAt: number;
  updatedAt: number;
}

export function compareByStack(a: SortableEntry, b: SortableEntry): number {
  const keyDiff = stackSortKey(a.stack).localeCompare(stackSortKey(b.stack));
  if (keyDiff !== 0) return keyDiff;
  return b.updatedAt - a.updatedAt || b.createdAt - a.createdAt || a.title.localeCompare(b.title);
}

export interface GallerySortable extends SortableEntry {
  isWeeklyWinner: boolean;
  isGrandWinner: boolean;
}

export function filterAndSortGallery<T extends GallerySortable>(
  cards: ReadonlyArray<T>,
  options: { sort: GallerySort; stackId: string },
): Array<T> {
  const filtered = options.stackId
    ? cards.filter((card) => matchesStack(card.stack, options.stackId))
    : [...cards];

  return filtered.sort((a, b) => {
    if (options.sort === "recent") {
      // Keep published winners pinned at the top of the default Most recent view.
      const aRank = (a.isGrandWinner ? 2 : 0) + (a.isWeeklyWinner ? 1 : 0);
      const bRank = (b.isGrandWinner ? 2 : 0) + (b.isWeeklyWinner ? 1 : 0);
      if (bRank !== aRank) return bRank - aRank;
      return b.updatedAt - a.updatedAt || b.createdAt - a.createdAt || a.title.localeCompare(b.title);
    }
    if (options.sort === "added_desc") {
      return b.createdAt - a.createdAt || a.title.localeCompare(b.title);
    }
    if (options.sort === "added_asc") {
      return a.createdAt - b.createdAt || a.title.localeCompare(b.title);
    }
    return compareByStack(a, b);
  });
}

export interface AdminSortable extends SortableEntry {
  id: string;
}

export function compareAdminSubmissions<T extends AdminSortable>(
  a: T,
  b: T,
  sort: AdminSort,
  scores: {
    aiScore: (id: string) => number;
    voteCount: (id: string) => number;
  },
): number {
  if (sort === "ai") {
    return scores.aiScore(b.id) - scores.aiScore(a.id) || b.updatedAt - a.updatedAt || a.title.localeCompare(b.title);
  }
  if (sort === "votes") {
    return scores.voteCount(b.id) - scores.voteCount(a.id) || b.updatedAt - a.updatedAt || a.title.localeCompare(b.title);
  }
  if (sort === "recent") {
    return b.updatedAt - a.updatedAt || b.createdAt - a.createdAt || a.title.localeCompare(b.title);
  }
  if (sort === "added_desc") {
    return b.createdAt - a.createdAt || a.title.localeCompare(b.title);
  }
  if (sort === "added_asc") {
    return a.createdAt - b.createdAt || a.title.localeCompare(b.title);
  }
  return compareByStack(a, b);
}

export interface GalleryCardTime {
  label: "Added" | "Updated";
  at: number;
  text: string;
}

// Kept between cards: building a formatter costs far more than using it.
const timeFormats = new Map<string, Array<Intl.DateTimeFormat>>();

function timeFormatsFor(timeZone: string | undefined): Array<Intl.DateTimeFormat> {
  const key = timeZone ?? "";
  let formats = timeFormats.get(key);
  if (!formats) {
    formats = [
      new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric" }),
      new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit", timeZoneName: "short" }),
    ];
    timeFormats.set(key, formats);
  }
  return formats;
}

/**
 * Date and time for a gallery card, e.g. "Dec 18 at 3:42 PM EST".
 * Uses the visitor's own time zone unless one is given.
 */
export function formatGalleryTime(ms: number, timeZone?: string): string {
  // Joined by hand because browsers disagree on "," or "at" between date and time.
  return timeFormatsFor(timeZone)
    .map((format) => format.format(ms))
    .join(" at ");
}

/** When a card was added and, if the builder edited it later, when it was last updated. */
export function galleryCardTimes(createdAt?: number, updatedAt?: number, timeZone?: string): Array<GalleryCardTime> {
  const times: Array<GalleryCardTime> = [];
  const add = (label: GalleryCardTime["label"], at: number | undefined) => {
    if (typeof at !== "number" || !Number.isFinite(at)) return;
    const text = formatGalleryTime(at, timeZone);
    // An edit within the same minute would only repeat the line above.
    if (times.some((time) => time.text === text || time.at >= at)) return;
    times.push({ label, at, text });
  };
  add("Added", createdAt);
  add("Updated", updatedAt);
  return times;
}
