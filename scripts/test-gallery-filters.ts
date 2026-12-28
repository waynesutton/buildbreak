// Run with Bun or Node 24.
import assert from "node:assert/strict";
import {
  compareAdminSubmissions,
  filterAndSortGallery,
  galleryCardTimes,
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

// Card times read in the visitor's own time zone, with the zone named.
const lines = (created?: number, updated?: number, timeZone = "America/Los_Angeles") =>
  galleryCardTimes(created, updated, timeZone).map((time) => `${time.label} ${time.text.replace(/\u202f/g, " ")}`);

assert.deepEqual(lines(dec16, dec16), ["Added Dec 16 at 12:00 PM PST"]);
assert.deepEqual(lines(dec16, dec19), ["Added Dec 16 at 12:00 PM PST", "Updated Dec 19 at 12:00 PM PST"]);
assert.deepEqual(lines(dec16, dec16 + 45 * 60_000), ["Added Dec 16 at 12:00 PM PST", "Updated Dec 16 at 12:45 PM PST"]);
assert.deepEqual(lines(dec16, dec16 + 30_000), ["Added Dec 16 at 12:00 PM PST"], "same minute isn't an update");
assert.deepEqual(lines(dec16, dec15), ["Added Dec 16 at 12:00 PM PST"], "an update can't come first");
assert.deepEqual(lines(undefined, dec19), ["Updated Dec 19 at 12:00 PM PST"]);
assert.deepEqual(lines(undefined, undefined), []);
assert.deepEqual(lines(Number.NaN, undefined), []);

// The same moment lands on the next day further east.
const lateSunday = Date.UTC(2026, 11, 28, 7, 30);
assert.deepEqual(lines(lateSunday, lateSunday), ["Added Dec 27 at 11:30 PM PST"]);
assert.deepEqual(lines(lateSunday, lateSunday, "America/New_York"), ["Added Dec 28 at 2:30 AM EST"]);
assert.deepEqual(lines(lateSunday, lateSunday, "Asia/Kolkata"), ["Added Dec 28 at 1:00 PM GMT+5:30"]);

// With no zone given, it follows the device.
const device = Intl.DateTimeFormat().resolvedOptions().timeZone;
assert.equal(galleryCardTimes(dec16, dec16)[0].text, galleryCardTimes(dec16, dec16, device)[0].text);

console.log("Passed gallery and admin filter/sort tests.");
