// Run with: bun scripts/test-submission-draft.ts
import assert from "node:assert/strict";
import {
  draftForWeek,
  draftText,
  parseDraft,
  readDraft,
  type SubmissionDraft,
  writeDraft,
} from "../src/lib/submissionDraft";

const fields = {
  title: "Sample app", summary: "  ", demoUrl: "https://example.com", repoUrl: "", videoUrl: "",
  xHandle: "", linkedinUrl: "", teammateName: "", teammate: "", teammateLinkedinUrl: "",
  teammateEmail: "", stack: ["convex"],
};
const fresh: SubmissionDraft = { weekId: "week-2", basedOn: null, hadImage: false, fields };
const edit: SubmissionDraft = { ...fresh, basedOn: 100 };
const entry = (weekId: string, updatedAt: number) => ({ weekId, updatedAt });

// Never submitted: kept for its own week, then carried to the next form.
assert.equal(draftForWeek(fresh, "week-2", []), fresh);
assert.equal(draftForWeek(fresh, "week-3", []), fresh);
assert.equal(draftForWeek(fresh, "week-3", [entry("week-3", 5)]), null, "never replaces a submitted app");
assert.equal(draftForWeek(fresh, "week-2", [entry("week-2", 5)]), null, "dropped once submitted elsewhere");

// An unsaved edit stays with its own week.
assert.equal(draftForWeek(edit, "week-2", [entry("week-2", 100)]), edit);
assert.equal(draftForWeek(edit, "week-3", [entry("week-2", 100)]), null);
assert.equal(draftForWeek(edit, "week-2", [entry("week-2", 200)]), null, "a newer save wins");
assert.equal(draftForWeek(edit, "week-2", []), null, "dropped once the entry is removed");

assert.deepEqual(parseDraft(JSON.stringify(edit)), edit);
for (const bad of [null, "", "null", "{", "{}", JSON.stringify({ ...fresh, fields: { title: 1 } })]) {
  assert.equal(parseDraft(bad), null, `refuses ${bad}`);
}
assert.equal(draftText(fresh, ["Convex"]), "App name: Sample app\nLive URL: https://example.com\nBuilt with: Convex");

// Storage works per account, and memory takes over when the browser refuses it.
const store = new Map<string, string>();
let refuse = false;
const guard = () => { if (refuse) throw new Error("refused"); };
Object.assign(globalThis, { window: { localStorage: {
  getItem: (key: string) => { guard(); return store.get(key) ?? null; },
  setItem: (key: string, value: string) => { guard(); store.set(key, value); },
  removeItem: (key: string) => { guard(); store.delete(key); },
} } });
for (refuse of [false, true]) {
  writeDraft("a", fresh);
  assert.deepEqual(parseDraft(readDraft("a")), fresh);
  assert.equal(readDraft("b"), null, "another account sees nothing");
  writeDraft("a", null);
  assert.equal(readDraft("a"), null);
}

console.log("Submission draft checks passed.");
