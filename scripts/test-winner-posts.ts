// Run with Bun and convex-test available. Only the session lookup is stubbed, and the AI never runs.
import { mock } from "bun:test";
import assert from "node:assert/strict";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import type { MutationCtx, QueryCtx } from "../convex/_generated/server";
import { cleanBlurb, composePost, postLength } from "../convex/winnerPostText";

const parts = {
  slotKey: "week-1", weekId: "week-1", title: "Sample", builderName: "Ada", xHandle: "ada",
  teammateName: "Ben", blurb: "Turns notes into tasks.",
  demoUrl: "https://sample.example/" + "a".repeat(200), repoUrl: "https://github.com/example/sample",
};
assert.equal(composePost(parts), [
  "Sample by @ada and Ben won Week 1 of Build Break.", "", "Turns notes into tasks.", "",
  `App: ${parts.demoUrl}`, `Code: ${parts.repoUrl}`, "More builds: https://buildbreak.sh/gallery?week=week-1",
].join("\n"));
assert.match(composePost({ ...parts, slotKey: "grand" }), /won the Build Break Grand Prize\./);
const long = composePost({ ...parts, title: "Long title ".repeat(20), blurb: "Sorts words for people ".repeat(12) });
assert.ok(postLength(long) <= 280 && long.includes(parts.demoUrl) && long.includes(parts.repoUrl));
assert.equal(postLength(parts.demoUrl), 23);
assert.equal(postLength("日本 🎉"), 7);
assert.equal(cleanBlurb('"Helps @ben sort #mail \u2014 fast 🎉 https://bad.example"'), "Helps ben sort mail, fast.");

process.env.SUPER_ADMIN_EMAILS = "super@example.com";
mock.module("@convex-dev/auth/server", () => ({
  getAuthUserId: async (ctx: QueryCtx) => (await ctx.auth.getUserIdentity())?.subject ?? null,
}));
// Stands in for the AI action, so scheduled runs stay offline.
mock.module("../convex/aiScanner", () => ({}));
const { convexTest } = await import(process.env.CONVEX_TEST_PATH ?? "convex-test");
const t = convexTest(schema, {
  "./_generated/api.js": () => import("../convex/_generated/api"),
  "./winnerPosts.ts": () => import("../convex/winnerPosts"),
});
const ids = await t.run(async ({ db }: MutationCtx) => {
  const user = async (name: string, email: string) => {
    const id = await db.insert("users", { name, provider: "github", createdAt: 1, isAdmin: true });
    await db.insert("userContacts", { userId: id, email, emailVerified: true });
    return id;
  };
  const boss = await user("Boss", "super@example.com");
  const judge = await user("Judge", "judge@example.com");
  const add = (weekId: string, flags: object) =>
    db.insert("submissions", {
      userId: judge, weekId, title: "App " + weekId, summary: "An app", demoUrl: "https://example.com",
      repoUrl: "https://github.com/example/app", status: "approved", createdAt: 1, updatedAt: 1, ...flags,
    } as never);
  return {
    boss, judge,
    first: await add("week-1", { weeklyWinner: true, grandWinner: true }),
    second: await add("week-2", { weeklyWinner: true }),
    loser: await add("week-2", {}),
  };
});
const as = (subject: string) => t.withIdentity({ subject });
const list = () => as(ids.boss).query(api.winnerPosts.list, {});
const row = (submissionId: string) =>
  t.run(async ({ db }: MutationCtx) => (await db.query("winnerPosts").take(10)).find((p) => p.submissionId === submissionId)!);

assert.equal((await list()).length, 3);
await assert.rejects(as(ids.judge).query(api.winnerPosts.list, {}), /Super admins only/);
await assert.rejects(as(ids.judge).mutation(api.winnerPosts.write, { submissionId: ids.first }), /Super admins only/);
await assert.rejects(as(ids.judge).mutation(api.winnerPosts.writeMissing, {}), /Super admins only/);
await assert.rejects(as(ids.boss).mutation(api.winnerPosts.write, { submissionId: ids.loser }), /winner first/);

await as(ids.boss).mutation(api.winnerPosts.write, { submissionId: ids.first });
const run = (await row(ids.first)).startedAt!;
await t.mutation(internal.winnerPosts.save, { submissionId: ids.first, startedAt: run - 1, blurb: "Stale." });
assert.equal((await row(ids.first)).blurb, undefined);
await t.mutation(internal.winnerPosts.save, { submissionId: ids.first, startedAt: run, blurb: "Sorts mail." });
const texts = (await list()).filter((p: { text: string | null }) => p.text).map((p: { text: string }) => p.text.split("\n")[0]);
assert.deepEqual(texts, ["App week-1 by Judge won Week 1 of Build Break.", "App week-1 by Judge won the Build Break Grand Prize."]);

assert.equal(await as(ids.boss).mutation(api.winnerPosts.writeMissing, {}), 1);
assert.equal(await as(ids.boss).mutation(api.winnerPosts.writeMissing, {}), 0);
const second = (await row(ids.second)).startedAt!;
await t.mutation(internal.winnerPosts.save, { submissionId: ids.second, startedAt: second, error: "Try again." });
assert.equal(await as(ids.boss).mutation(api.winnerPosts.writeMissing, {}), 1);
console.log("Passed post text, X length, access, stale runs, shared rows and backfill.");
process.exit(0);
