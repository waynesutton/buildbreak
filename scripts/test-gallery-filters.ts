// Run with Bun or Node 24.
import assert from "node:assert/strict";
import {
  compareAdminSubmissions,
  filterAndSortGallery,
  galleryCardDateLine,
  isGallerySort,
  isKnownStackId,
  matchesStack,
  partnerStackSummary,
  stackOptionsFor,
  stackSortKey,
} from "../src/lib/submissionFilters.ts";

const dec15 = Date.UTC(2026, 11, 15, 20, 0);
const dec16 = Date.UTC(2026, 11, 16, 20, 0);
const dec17 = Date.UTC(2026, 11, 17, 20, 0);
const dec18 = Date.UTC(2026, 11, 18, 20, 0);
const dec19 = Date.UTC(2026, 11, 19, 20, 0);

const galleryCards = [
  {
    id: "winner-day1",
    title: "Early Winner",
    stack: ["convex", "workos"],
    createdAt: dec15,
    updatedAt: dec15,
    isWeeklyWinner: true,
    isGrandWinner: false,
  },
  {
    id: "firecrawl-edited",
    title: "Crawler App",
    stack: ["convex", "firecrawl"],
    createdAt: dec16,
    updatedAt: dec19,
    isWeeklyWinner: false,
    isGrandWinner: false,
  },
  {
    id: "anchor-newest",
    title: "Anchor Pilot",
    stack: ["convex", "anchorbrowser", "firecrawl"],
    createdAt: dec18,
    updatedAt: dec18,
    isWeeklyWinner: false,
    isGrandWinner: false,
  },
  {
    id: "convex-only",
    title: "Solo Convex",
    stack: ["convex"],
    createdAt: dec17,
    updatedAt: dec17,
    isWeeklyWinner: false,
    isGrandWinner: false,
  },
];

// Validation helpers.
assert.equal(isGallerySort("recent"), true);
assert.equal(isGallerySort("added_desc"), true);
assert.equal(isGallerySort("added_asc"), true);
assert.equal(isGallerySort("stack"), true);
assert.equal(isGallerySort("random"), false);
assert.equal(isGallerySort(null), false);
assert.equal(isKnownStackId("firecrawl"), true);
assert.equal(isKnownStackId("not-a-partner"), false);

// Stack option counts are alphabetical by partner name and skip unknown ids.
assert.deepEqual(
  stackOptionsFor([
    ...galleryCards,
    { stack: ["convex", "convex", "unknown-id"] },
  ]),
  [
    { id: "anchorbrowser", name: "Anchor Browser", count: 1 },
    { id: "convex", name: "Convex", count: 5 },
    { id: "firecrawl", name: "Firecrawl", count: 2 },
    { id: "workos", name: "WorkOS", count: 1 },
  ],
);

// Public gallery: Most recent pins published winners first, then orders by updatedAt desc.
assert.deepEqual(
  filterAndSortGallery(galleryCards, { sort: "recent", stackId: "" }).map((c) => c.id),
  ["winner-day1", "firecrawl-edited", "anchor-newest", "convex-only"],
);

// Public gallery: Date added (newest) strictly orders by createdAt desc.
assert.deepEqual(
  filterAndSortGallery(galleryCards, { sort: "added_desc", stackId: "" }).map((c) => c.id),
  ["anchor-newest", "convex-only", "firecrawl-edited", "winner-day1"],
);

// Public gallery: Date added (oldest) strictly orders by createdAt asc.
assert.deepEqual(
  filterAndSortGallery(galleryCards, { sort: "added_asc", stackId: "" }).map((c) => c.id),
  ["winner-day1", "firecrawl-edited", "convex-only", "anchor-newest"],
);

// Public gallery: Stack used groups by alphabetical non-Convex partner stack, Convex-only after, empty last.
assert.deepEqual(
  filterAndSortGallery(galleryCards, { sort: "stack", stackId: "" }).map((c) => c.id),
  ["anchor-newest", "firecrawl-edited", "winner-day1", "convex-only"],
);
assert.ok(stackSortKey(["convex"]) < stackSortKey([]));
assert.equal(partnerStackSummary(["convex", "firecrawl", "workos"]), "WorkOS, Firecrawl");
assert.equal(partnerStackSummary(["convex"]), "Convex");
assert.equal(partnerStackSummary([]), "No stack listed");

// Public gallery: Filtering by stack combines cleanly with every sort mode.
assert.deepEqual(
  filterAndSortGallery(galleryCards, { sort: "recent", stackId: "firecrawl" }).map((c) => c.id),
  ["firecrawl-edited", "anchor-newest"],
);
assert.deepEqual(
  filterAndSortGallery(galleryCards, { sort: "added_desc", stackId: "firecrawl" }).map((c) => c.id),
  ["anchor-newest", "firecrawl-edited"],
);
assert.deepEqual(
  filterAndSortGallery(galleryCards, { sort: "added_asc", stackId: "firecrawl" }).map((c) => c.id),
  ["firecrawl-edited", "anchor-newest"],
);
assert.equal(matchesStack(["convex", "firecrawl"], ""), true);
assert.equal(matchesStack(["convex", "firecrawl"], "firecrawl"), true);
assert.equal(matchesStack(["convex", "firecrawl"], "workos"), false);

// Admin submission sorting: AI, Votes, Most recent, Date added newest/oldest, Stack used.
const adminRows = [
  { id: "a", title: "Alpha", stack: ["convex", "workos"], createdAt: dec15, updatedAt: dec16 },
  { id: "b", title: "Beta", stack: ["convex", "daytona"], createdAt: dec18, updatedAt: dec18 },
  { id: "c", title: "Gamma", stack: ["convex", "firecrawl"], createdAt: dec16, updatedAt: dec19 },
];
const scores = {
  aiScore: (id: string) => ({ a: 9, b: 7, c: 8 }[id] ?? -1),
  voteCount: (id: string) => ({ a: 1, b: 4, c: 2 }[id] ?? 0),
};
const sortAdmin = (sort: "ai" | "votes" | "recent" | "added_desc" | "added_asc" | "stack") =>
  [...adminRows].sort((x, y) => compareAdminSubmissions(x, y, sort, scores)).map((r) => r.id);

assert.deepEqual(sortAdmin("ai"), ["a", "c", "b"]);
assert.deepEqual(sortAdmin("votes"), ["b", "c", "a"]);
assert.deepEqual(sortAdmin("recent"), ["c", "b", "a"]);
assert.deepEqual(sortAdmin("added_desc"), ["b", "c", "a"]);
assert.deepEqual(sortAdmin("added_asc"), ["a", "c", "b"]);
assert.deepEqual(sortAdmin("stack"), ["b", "c", "a"]);

// Gallery date lines in PT (including safe fallback if timestamps are absent).
assert.equal(galleryCardDateLine(dec16, dec16), "Added Dec 16");
assert.equal(galleryCardDateLine(dec16, dec19), "Added Dec 16 · Updated Dec 19");
assert.equal(galleryCardDateLine(undefined, dec19), "Updated Dec 19");
assert.equal(galleryCardDateLine(undefined, undefined), "");

console.log("Passed gallery and admin filter/sort tests.");
