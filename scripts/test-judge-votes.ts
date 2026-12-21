// Run with Bun and convex-test available. Only the session lookup is stubbed.
import { mock } from "bun:test";
import assert from "node:assert/strict";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import type { MutationCtx, QueryCtx } from "../convex/_generated/server";

mock.module("@convex-dev/auth/server", () => ({
  getAuthUserId: async (ctx: QueryCtx) => (await ctx.auth.getUserIdentity())?.subject ?? null,
}));
const { convexTest } = await import(process.env.CONVEX_TEST_PATH ?? "convex-test");
const t = convexTest(schema, {
  "./_generated/api.js": () => import("../convex/_generated/api"),
  "./judging.ts": () => import("../convex/judging"),
});
const { ada, ben, builder, entry } = await t.run(async ({ db }: MutationCtx) => {
  const add = (name: string, isAdmin: boolean) =>
    db.insert("users", { name, provider: "github", createdAt: 1, isAdmin });
  const [ada, ben, builder] = [await add("Judge A", true), await add("Judge B", true), await add("Builder", false)];
  const entry = await db.insert("submissions", {
    userId: builder, weekId: "week-1", title: "App", summary: "An app", demoUrl: "https://example.com",
    repoUrl: "https://github.com/example/app", stack: [], status: "approved", createdAt: 1, updatedAt: 1,
  } as never);
  return { ada, ben, builder, entry };
});
const as = (subject: string) => t.withIdentity({ subject });
const read = async (who: string) => (await as(who).query(api.judging.getWeekJudgingData, { weekId: "week-1" })).votes[0];

await as(ada).mutation(api.judging.toggleVote, { submissionId: entry, vote: true });
await as(ben).mutation(api.judging.toggleVote, { submissionId: entry, vote: true, note: " Solid demo " });
const seen = await read(ada);
assert.equal(seen.count, 2);
assert.deepEqual(seen.voters.map(({ judgeId, name, isYou, note }: (typeof seen.voters)[number]) => [judgeId, name, isYou, note]), [
  [ada, "Judge A", true, null],
  [ben, "Judge B", false, "Solid demo"],
]);
const castAt = seen.voters[0].votedAt;
await as(ada).mutation(api.judging.toggleVote, { submissionId: entry, vote: true, note: "Later note" });
assert.equal((await read(ben)).voters[0].votedAt, castAt);
assert.equal((await read(ben)).count, 2);
await as(ada).mutation(api.judging.toggleVote, { submissionId: entry, vote: false });
assert.deepEqual((await read(ben)).voters.map((voter: { name: string }) => voter.name), ["Judge B"]);
await assert.rejects(read(builder), /Admins only/);
await assert.rejects(t.query(api.judging.getWeekJudgingData, { weekId: "week-1" }), /Sign in first/);
console.log("Passed voter names, notes, vote time, removal and admin-only access.");
