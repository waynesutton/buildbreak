// Run with Bun and convex-test available. Only the session lookup is stubbed.
import { mock } from "bun:test";
import assert from "node:assert/strict";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import type { MutationCtx, QueryCtx } from "../convex/_generated/server";

mock.module("@convex-dev/auth/server", () => ({
  getAuthUserId: async (ctx: QueryCtx) => (await ctx.auth.getUserIdentity())?.subject ?? null,
}));
const { convexTest } = await import(process.env.CONVEX_TEST_PATH ?? "convex-test");
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const now = Date.now();
const anchorHourMs = Math.floor(now / HOUR) * HOUR;
const RANGES = ["today", "yesterday", "24h", "7d", "30d", "90d", "6m", "12m", "all"] as const;

const setup = () =>
  convexTest(schema, {
    "./_generated/api.js": () => import("../convex/_generated/api"),
    "./analytics.ts": () => import("../convex/analytics"),
  });
type T = ReturnType<typeof setup>;

const seed = (t: T, ages: number[]) =>
  t.run(async ({ db }: MutationCtx) => {
    for (const [i, age] of ages.entries()) {
      await db.insert("pageViews", {
        path: i % 2 ? "/gallery" : "/", referrer: "Google", country: "US", city: "Austin",
        lat: 30.5, lon: -97.5, sessionKey: `s-${i}`, isNewSession: true, createdAt: now - age,
      });
      await db.insert("sessionSummaries", { durationMs: 60_000, bounced: i % 2 === 0, endedAt: now - age });
    }
  });
const rollup = async (t: T) => {
  while ((await t.mutation(internal.analytics.rollupAnalytics, {})).processedViews > 0);
};
const read = (t: T) =>
  t.run(async ({ db }: MutationCtx) => ({
    views: (await db.query("pageViews").collect()).map((row) => now - row.createdAt),
    sessions: (await db.query("sessionSummaries").collect()).map((row) => now - row.endedAt),
    hourly: await db.query("hourlyStats").collect(),
    daily: await db.query("dailyStats").collect(),
  }));

// 1. Old rows go, recent rows stay, and every range on the admin stats page reads the same.
{
  const t = setup();
  const adminId = await t.run(({ db }: MutationCtx) =>
    db.insert("users", { name: "Admin", provider: "github", createdAt: 1, isAdmin: true }),
  );
  const stats = async () => {
    const admin = t.withIdentity({ subject: adminId });
    const out = [];
    for (const range of RANGES) out.push(await admin.query(api.analytics.getStats, { range, anchorHourMs }));
    return out;
  };
  const kept = [30 * DAY - HOUR, 5 * DAY, DAY, 1_000];
  await seed(t, [200 * DAY, 60 * DAY, 30 * DAY + HOUR, ...kept]);
  await rollup(t);
  const before = await read(t);
  const statsBefore = await stats();
  assert.equal(statsBefore.at(-1)?.pageviews, 7);

  assert.deepEqual(await t.mutation(internal.analytics.pruneRawAnalytics, {}), { deletedViews: 3, deletedSessions: 3 });
  const after = await read(t);
  assert.deepEqual(after.views, kept);
  assert.deepEqual(after.sessions, kept);
  assert.deepEqual(after.hourly, before.hourly);
  assert.deepEqual(after.daily, before.daily);
  assert.deepEqual(await stats(), statsBefore);
  console.log(`PASS deletes only rows past 30 days; all ${RANGES.length} admin ranges unchanged (all time: 7 views before and after)`);

  await rollup(t);
  assert.deepEqual(await stats(), statsBefore);
  assert.deepEqual(await t.mutation(internal.analytics.pruneRawAnalytics, {}), { deletedViews: 0, deletedSessions: 0 });
  console.log("PASS later rollups and repeat cleanups change nothing");

  await assert.rejects(t.query(api.analytics.getStats, { range: "all", anchorHourMs }));
  console.log("PASS signed-out callers still can't read stats");
}

// 2. Rows the rollup hasn't counted are kept, however old.
{
  const t = setup();
  await seed(t, [50 * DAY, 45 * DAY, 40 * DAY]);
  await t.mutation(internal.analytics.pruneRawAnalytics, {});
  assert.equal((await read(t)).views.length, 3);
  await t.run(({ db }: MutationCtx) =>
    db.insert("rollupCursor", { key: "main", lastPageViewCreatedAt: now - 45 * DAY, lastSessionEndedAt: now - 45 * DAY }),
  );
  await t.mutation(internal.analytics.pruneRawAnalytics, {});
  const left = await read(t);
  assert.deepEqual(left.views, [45 * DAY, 40 * DAY]);
  assert.deepEqual(left.sessions, [45 * DAY, 40 * DAY]);
  console.log("PASS uncounted rows survive when the rollup has not run or is behind");
}

// 3. A backlog larger than one batch clears itself through scheduled follow-ups.
{
  const t = setup();
  await seed(t, [...Array.from({ length: 1_100 }, (_, i) => 60 * DAY - i), 1_000]);
  await rollup(t);
  const { daily } = await read(t);
  assert.deepEqual(await t.mutation(internal.analytics.pruneRawAnalytics, {}), { deletedViews: 500, deletedSessions: 500 });
  for (let i = 0; i < 100 && (await read(t)).views.length > 1; i++) await Bun.sleep(20);
  await t.finishInProgressScheduledFunctions();
  const left = await read(t);
  assert.deepEqual([left.views, left.sessions], [[1_000], [1_000]]);
  assert.deepEqual(left.daily, daily);
  assert.equal(daily.reduce((sum: number, day: { pageviews: number }) => sum + day.pageviews, 0), 1_101);
  console.log("PASS 1,100 row backlog cleared in batches; daily totals still add up to 1,101");
}
