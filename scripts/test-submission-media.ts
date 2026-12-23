// Run with Bun and convex-test available. Only the session lookup and clock are stubbed.
import { mock, setSystemTime } from "bun:test";
import assert from "node:assert/strict";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import type { MutationCtx, QueryCtx } from "../convex/_generated/server";
import { videoEmbed } from "../src/lib/videoEmbed";

const id = "dQw4w9WgXcQ";
const youtube = "https://www.youtube-nocookie.com/embed/" + id;
const loom = "0123456789abcdef0123456789abcdef";
const plays: Array<[string, string]> = [
  [`https://www.youtube.com/watch?v=${id}&t=10`, youtube],
  [`https://m.youtube.com/watch?app=desktop&v=${id}`, youtube],
  [`https://youtu.be/${id}?si=abc`, youtube],
  [`https://youtube.com/shorts/${id}`, youtube],
  ["https://vimeo.com/123456", "https://player.vimeo.com/video/123456"],
  ["https://vimeo.com/123456/abc123", "https://player.vimeo.com/video/123456?h=abc123"],
  [`https://www.loom.com/share/${loom}?sid=1`, "https://www.loom.com/embed/" + loom],
  [`https://www.loom.com/share/My-demo-${loom}`, "https://www.loom.com/embed/" + loom],
  ["https://drive.google.com/file/d/a_B-1/view", "https://drive.google.com/file/d/a_B-1/preview"],
  ["https://example.com/demo.mp4?x=1", "https://example.com/demo.mp4?x=1"],
];
for (const [url, src] of plays) assert.equal(videoEmbed(url)?.src, src, url);
for (const url of [
  "https://x.com/a/status/1",
  `https://evil.example/youtube.com/watch?v=${id}`,
  `https://youtube.com.evil.example/watch?v=${id}`,
  "https://youtube.com/@channel",
  "javascript:alert(1)//.mp4",
  "not a link",
]) assert.equal(videoEmbed(url), null, url);

mock.module("@convex-dev/auth/server", () => ({
  getAuthUserId: async (ctx: QueryCtx) => (await ctx.auth.getUserIdentity())?.subject ?? null,
}));
setSystemTime(new Date(Date.UTC(2026, 11, 23)));
const { convexTest } = await import(process.env.CONVEX_TEST_PATH ?? "convex-test");
const t = convexTest(schema, {
  "./_generated/api.js": () => import("../convex/_generated/api"),
  "./submissions.ts": () => import("../convex/submissions"),
  "./admin.ts": () => import("../convex/admin"),
  "./profiles.ts": () => import("../convex/profiles"),
});
const { builder, admin, image, text } = await t.run(async (ctx: MutationCtx & { storage: { store: (b: Blob) => Promise<string> } }) => ({
  builder: await ctx.db.insert("users", { name: "Builder", username: "builder", provider: "github", createdAt: 1 }),
  admin: await ctx.db.insert("users", { name: "Judge", provider: "github", createdAt: 1, isAdmin: true }),
  image: await ctx.storage.store(new Blob(["png"], { type: "image/png" })),
  text: await ctx.storage.store(new Blob(["hi"], { type: "text/plain" })),
}));
// convex-test doesn't record a stored file's type, and the server checks it.
await t.run(async ({ db }: MutationCtx) => {
  await db.patch(image as never, { contentType: "image/png" } as never);
  await db.patch(text as never, { contentType: "text/plain" } as never);
});
const me = t.withIdentity({ subject: builder });
const base = {
  weekId: "week-2", title: "App", summary: "An app", demoUrl: "https://example.com",
  repoUrl: "https://github.com/example/app", stack: ["convex", "daytona"],
};
const save = (extra: object) => me.mutation(api.submissions.upsertMySubmission, { ...base, ...extra });
const mine = async () => (await me.query(api.submissions.mySubmissions, {}))[0];

// Both are optional.
assert.deepEqual(await save({}), { status: "saved" });
assert.equal((await mine()).videoUrl, null);
assert.equal((await mine()).screenshotUrl, null);

assert.deepEqual(await save({ screenshotId: image, videoUrl: ` youtu.be/${id} ` }), { status: "saved" });
assert.equal((await mine()).videoUrl, "https://youtu.be/" + id);

// Bad links and non-images are refused and leave the saved entry alone.
for (const videoUrl of ["javascript:alert(1)", "data:text/html,hi", "ftp://example.com/a.mp4", "https://e.co/" + "a".repeat(300)]) {
  assert.equal((await save({ screenshotId: image, videoUrl })).status, "error", videoUrl);
}
assert.equal((await save({ screenshotId: text })).status, "error");
assert.equal((await mine()).videoUrl, "https://youtu.be/" + id);

// In review: admins see both, the public sees nothing.
const [row] = await t.withIdentity({ subject: admin }).query(api.admin.listSubmissions, { weekId: "week-2" });
assert.equal(row.videoUrl, "https://youtu.be/" + id);
assert.ok(row.screenshotUrl);
assert.deepEqual(await t.query(api.submissions.listByWeek, { weekId: "week-2" }), []);
await t.run(({ db }: MutationCtx) => db.patch("submissions", row.id, { status: "approved" }));
const [card] = await t.query(api.submissions.listByWeek, { weekId: "week-2" });
assert.equal(card.videoUrl, "https://youtu.be/" + id);
assert.ok(card.screenshotUrl);
const profile = await t.query(api.profiles.byUsername, { username: "builder" });
assert.equal(profile.projects[0].videoUrl, "https://youtu.be/" + id);

// Leaving both out removes them, and the old image file goes too.
await save({});
assert.equal((await mine()).videoUrl, null);
assert.equal((await mine()).screenshotUrl, null);
assert.equal(await t.run((ctx: MutationCtx) => ctx.db.system.get("_storage", image as never)), null);
console.log("Passed embeds, optional image and video, refused links, public visibility and removal.");
process.exit(0);
