// Run with Bun.
import assert from "node:assert/strict";
import { arrangeGallery, searchGallery, searchTerms } from "../src/lib/gallerySearch.ts";

const day = (n: number) => Date.UTC(2026, 11, n, 20, 0);
const base = {
  summary: "",
  demoUrl: "https://demo.vercel.app",
  repoUrl: "https://github.com/someone/repo",
  stack: ["convex"],
  builderName: "Builder",
  builderUsername: null,
  builderGithubLogin: null,
  xHandle: null,
  teammateName: null,
  teammate: null,
  isWeeklyWinner: false,
  isGrandWinner: false,
};
const cards = [
  {
    ...base,
    id: "stack",
    title: "Price Watch",
    summary: "Tracks shop prices and sends an email.",
    stack: ["convex", "firecrawl"],
    builderName: "José Álvarez",
    builderUsername: "jose-builds",
    createdAt: day(20),
    updatedAt: day(20),
  },
  {
    ...base,
    id: "title",
    title: "Crawl Desk",
    summary: "An AI inbox for research.",
    demoUrl: "https://crawldesk.dev/app",
    repoUrl: "https://github.com/mlee/crawl-desk",
    builderName: "Morgan Lee",
    builderGithubLogin: "mlee",
    xHandle: "morganships",
    teammateName: "Sam Ortiz",
    teammate: "samcodes",
    createdAt: day(15),
    updatedAt: day(15),
  },
  {
    ...base,
    id: "winner",
    title: "Quiet Hours",
    summary: "Books a room and crawls calendars.",
    createdAt: day(16),
    updatedAt: day(16),
    isWeeklyWinner: true,
  },
];
const find = (query: string) => searchGallery(cards, searchTerms(query)).map((c) => c.id);

// Titles, descriptions and partner names, in any case and part way through a word.
assert.deepEqual(find("QUIET"), ["winner"]);
assert.deepEqual(find("prices"), ["stack"]);
assert.deepEqual(find("firecrawl"), ["stack"]);
assert.deepEqual(find("crawl"), ["stack", "title", "winner"]);

// People: name, profile URL name, GitHub login, X handle and teammate.
assert.deepEqual(find("jose alvarez"), ["stack"]);
assert.deepEqual(find("jose-builds"), ["stack"]);
assert.deepEqual(find("mlee"), ["title"]);
assert.deepEqual(find("@morganships"), ["title"]);
assert.deepEqual(find("sam ortiz"), ["title"]);
assert.deepEqual(find("@SamCodes"), ["title"]);

// Every word has to match, and words can come from different fields.
assert.deepEqual(find("morgan inbox"), ["title"]);
assert.deepEqual(find("morgan prices"), []);

// Short words match from the start of a word, so "ai" skips "email".
assert.deepEqual(find("ai"), ["title"]);

// Links match when the search looks like one. "vercel" alone doesn't.
assert.deepEqual(find("https://www.github.com/mlee/crawl-desk/"), ["title"]);
assert.deepEqual(find("crawldesk.dev"), ["title"]);
assert.deepEqual(find("vercel"), []);

// Blank searches keep everything, and punctuation is plain text, not a pattern.
assert.deepEqual(find("   "), ["stack", "title", "winner"]);
assert.deepEqual(find("@"), ["stack", "title", "winner"]);
assert.deepEqual(find("(.*"), []);

// Best match: title first, then partner, then description, ahead of the pinned winner.
const arrange = (query: string, sort: "recent" | "added_asc", stackId = "") => {
  const terms = searchTerms(query);
  return arrangeGallery(searchGallery(cards, terms), { terms, sort, stackId }).map((c) => c.id);
};
assert.deepEqual(arrange("crawl", "recent"), ["title", "stack", "winner"]);
assert.deepEqual(arrange("", "recent"), ["winner", "stack", "title"]);
// A chosen sort still wins over relevance, and the stack filter still applies.
assert.deepEqual(arrange("crawl", "added_asc"), ["title", "winner", "stack"]);
assert.deepEqual(arrange("crawl", "recent", "firecrawl"), ["stack"]);

console.log("Passed gallery search tests.");
