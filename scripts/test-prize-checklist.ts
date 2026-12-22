// Run with Bun and convex-test available. Only the session lookup is stubbed.
import { mock } from "bun:test";
import assert from "node:assert/strict";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import type { MutationCtx, QueryCtx } from "../convex/_generated/server";

process.env.SUPER_ADMIN_EMAILS = "super@example.com";
mock.module("@convex-dev/auth/server", () => ({
  getAuthUserId: async (ctx: QueryCtx) => (await ctx.auth.getUserIdentity())?.subject ?? null,
}));
const { convexTest } = await import(process.env.CONVEX_TEST_PATH ?? "convex-test");
const t = convexTest(schema, {
  "./_generated/api.js": () => import("../convex/_generated/api"),
  "./prizeChecklist.ts": () => import("../convex/prizeChecklist"),
});
const ids = await t.run(async ({ db }: MutationCtx) => {
  const user = async (name: string, email: string, isAdmin: boolean) => {
    const id = await db.insert("users", { name, provider: "github", createdAt: 1, isAdmin });
    await db.insert("userContacts", { userId: id, email, emailVerified: true });
    return id;
  };
  const boss = await user("Boss", "super@example.com", true);
  const judge = await user("Judge", "judge@example.com", true);
  const builder = await user("Builder", "builder@example.com", false);
  const add = (weeklyWinner: boolean) =>
    db.insert("submissions", {
      userId: builder, weekId: "week-1", title: "App", summary: "An app", demoUrl: "https://example.com",
      repoUrl: "https://github.com/example/app", status: "approved", createdAt: 1, updatedAt: 1, weeklyWinner,
    } as never);
  return { boss, judge, builder, winner: await add(true), other: await add(false) };
});
const as = (subject: string) => t.withIdentity({ subject });
type Slot = { slotKey: string; items: Array<{ id: string; partner: string; prize: string; sentAt: number | null }> };
const read = async (who: string): Promise<Array<Slot>> => await as(who).query(api.prizeChecklist.list, {});
const week1 = async () => (await read(ids.boss)).find((slot) => slot.slotKey === "week-1")!.items;
const save = (who: string, text: string) => as(who).mutation(api.prizeChecklist.saveList, { slotKey: "week-1", text });
const check = (itemId: string, sent = true, submissionId = ids.winner) =>
  as(ids.judge).mutation(api.prizeChecklist.setSent, { slotKey: "week-1", submissionId, itemId, sent });

const lists = [{ slotKey: "week-1", text: "Acme: Lamp\nAcme: $5 in credits\n- Bolt: Mug" }, { slotKey: "week-3", text: "Acme: Secret" }];
assert.deepEqual(await t.mutation(internal.prizeChecklist.importLists, { lists }), ["week-1", "week-3"]);
assert.deepEqual(await t.mutation(internal.prizeChecklist.importLists, { lists }), []);

// Judges never see a week that has no winner. Super admins see all six.
assert.deepEqual((await read(ids.judge)).map((slot) => slot.slotKey), ["week-1"]);
assert.equal((await read(ids.boss)).length, 6);
await assert.rejects(read(ids.builder), /Admins only/);
await assert.rejects(t.query(api.prizeChecklist.list, {}), /Sign in first/);
await assert.rejects(save(ids.judge, "Acme: Lamp"), /Super admins only/);

const [lamp, credits, mug] = await week1();
await check(credits.id);
await check(mug.id);
await check(mug.id, false);
assert.deepEqual((await week1()).map((item) => item.sentAt !== null), [false, true, false]);
await assert.rejects(check(lamp.id, true, ids.other), /winner changed/);
await assert.rejects(check("nope"), /no longer on the list/);

// Rewording and reordering keep the checkmark. A new line starts unchecked.
await save(ids.boss, "Bolt: Big mug\nAcme: $5 in credits\nAcme: Desk lamp\nCord: Cable");
const after = await week1();
assert.deepEqual(after.slice(0, 3).map((item) => item.id), [mug.id, credits.id, lamp.id]);
assert.deepEqual(after.map((item) => item.sentAt !== null), [false, true, false, false]);
await assert.rejects(save(ids.boss, "No separator here"), /Partner: prize/);
assert.equal((await week1()).length, 4);
await t.mutation(internal.prizeChecklist.importLists, { lists, replace: true });
assert.equal((await week1()).find((item) => item.id === credits.id)?.sentAt !== null, true);
assert.equal((await week1()).length, 3);
console.log("Passed import, access, private weeks, checking off and list edits.");
