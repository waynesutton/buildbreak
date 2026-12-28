// Run with Bun and convex-test available. Only the session lookup is stubbed.
import { mock, setSystemTime } from "bun:test";
import assert from "node:assert/strict";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import { PRIZE_WEEKS, type PrizeWeek } from "../convex/prizeModel";

// WEEK=week-2 replays the Week 2 release. Default is the newest week.
const week = (process.env.WEEK ?? "week-3") as PrizeWeek;
const { releaseAt, closesAt, hardware, offers } = PRIZE_WEEKS[week];
// convex-test never moves transaction time backwards, so rewind before the first write.
setSystemTime(releaseAt - 60000);

mock.module("@convex-dev/auth/server", () => ({
  getAuthUserId: async (ctx: import("../convex/_generated/server").QueryCtx) =>
    (await ctx.auth.getUserIdentity())?.subject ?? null,
}));
const { convexTest } = await import(
  process.env.CONVEX_TEST_PATH ?? "convex-test"
);
process.env.SUPER_ADMIN_EMAILS = "review@localhost";
const t = convexTest(schema, {
  "./_generated/api.js": () => import("../convex/_generated/api"),
  "./prizes.ts": () => import("../convex/prizes"),
});
const id = await t.run(
  async ({ db }: import("../convex/_generated/server").MutationCtx) => {
    const userId = await db.insert("users", {
      name: "Reviewer",
      provider: "github",
      createdAt: Date.now(),
    });
    await db.insert("userContacts", {
      userId,
      email: "review@localhost",
      emailVerified: true,
    });
    return userId;
  },
);
const admin = t.withIdentity({ subject: id });
const file = Bun.file(`prds/private/${week}.json`);
const { partners } = await import("../src/data/site-content.json");
const sheet = (await file.exists())
  ? await file.json()
  : {
      hardware: partners
        .slice(0, hardware)
        .map(({ id, name }) => ({
          partner: id,
          name,
          image: "watch",
          teamLimit: false,
        })),
      offers: partners
        .slice(0, offers)
        .map(({ id, name, href }) => ({
          partner: id,
          description: name,
          amount: "1",
          href,
        })),
    };
const p = api.prizes;
const read = async () => (await t.query(p.publishedWeeks, {}))[week] ?? null;
const request = { week, revision: 1, cancel: false, immediate: false };
setSystemTime(releaseAt - 60000);
await assert.rejects(t.query(p.review, { week }), /Sign in/);
const other = await t.run(
  async ({ db }: import("../convex/_generated/server").MutationCtx) =>
    db.insert("users", {
      name: "Builder",
      provider: "google",
      createdAt: Date.now(),
    }),
);
await assert.rejects(
  t.withIdentity({ subject: other }).query(p.review, { week }),
  /Super admins/,
);
await assert.rejects(t.mutation(p.stage, { week, sheet, revision: 0 }), /Sign in/);
await assert.rejects(t.mutation(p.queue, request), /Sign in/);
await assert.rejects(
  admin.mutation(p.stage, { week, sheet: { ...sheet, offers: [] }, revision: 0 }),
  /Expected/,
);
await admin.mutation(p.stage, { week, sheet, revision: 0 });
assert.equal(await read(), null);
await admin.mutation(p.queue, request);
await admin.mutation(p.queue, request);
assert.equal((await admin.query(p.review, { week })).status, "queued");
const job = await t.run(
  async ({ db }: import("../convex/_generated/server").MutationCtx) =>
    db.system.query("_scheduled_functions").unique(),
);
assert.equal(job.scheduledTime, releaseAt);
await t.mutation(internal.prizes.publish, { week, revision: 1 });
assert.equal(await read(), null);
await admin.mutation(p.queue, { ...request, cancel: true });
assert.equal((await admin.query(p.review, { week })).status, "draft");
await assert.rejects(admin.mutation(p.queue, request), /Review/);
setSystemTime(releaseAt);
await assert.rejects(
  admin.mutation(p.queue, { ...request, revision: 2 }),
  /changed/,
);
setSystemTime(closesAt);
await assert.rejects(
  admin.mutation(p.queue, { ...request, revision: 2, immediate: true }),
  /ended/,
);
setSystemTime(releaseAt - 60000);
await admin.mutation(p.queue, { ...request, revision: 2 });
setSystemTime(releaseAt);
await t.mutation(internal.prizes.publish, { week, revision: 1 });
assert.equal(await read(), null);
await t.mutation(internal.prizes.publish, { week, revision: 2 });
assert.deepEqual(await read(), sheet);
// The pre-Week 3 query still answers for Week 2 only.
assert.deepEqual(await t.query(p.published, {}), week === "week-2" ? sheet : null);
assert.deepEqual(Object.keys(await t.query(p.publishedWeeks, {})), [week]);
await assert.rejects(admin.mutation(p.stage, { week, sheet, revision: 2 }), /Review/);
console.log(
  `${week}: passed access, validation, privacy, queue, cancel, stale job, timing and release checks.`,
);
process.exit(0);
