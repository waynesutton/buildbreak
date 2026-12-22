import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { configuredModel } from "./judging";
import { requireSuperAdmin } from "./superAdmin";
import { composePost, postLength } from "./winnerPostText";

// X posts for picked winners (Admin > Winners). Nothing here posts to X: an admin copies the text.

// A run that never reported back can be started again after this long.
const STUCK_AFTER_MS = 90_000;

async function pickedWinners(ctx: QueryCtx | MutationCtx) {
  const [weekly, grand] = await Promise.all([
    ctx.db
      .query("submissions")
      .withIndex("by_weeklyWinner", (q) => q.eq("weeklyWinner", true))
      .take(20),
    ctx.db
      .query("submissions")
      .withIndex("by_grandWinner", (q) => q.eq("grandWinner", true))
      .take(1),
  ]);
  return [
    ...weekly.map((row) => ({ slotKey: row.weekId, row })),
    ...grand.map((row) => ({ slotKey: "grand", row })),
  ];
}

async function postFor(ctx: QueryCtx | MutationCtx, submissionId: Id<"submissions">) {
  return await ctx.db
    .query("winnerPosts")
    .withIndex("by_submissionId", (q) => q.eq("submissionId", submissionId))
    .unique();
}

/** One entry per picked winner. The text is null until someone asks for it. */
export const list = query({
  args: {},
  returns: v.array(
    v.object({
      slotKey: v.string(),
      submissionId: v.id("submissions"),
      text: v.union(v.string(), v.null()),
      length: v.number(),
      startedAt: v.union(v.number(), v.null()),
      error: v.union(v.string(), v.null()),
    }),
  ),
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    const winners = await pickedWinners(ctx);
    return await Promise.all(
      winners.map(async ({ slotKey, row }) => {
        const [post, builder] = await Promise.all([
          postFor(ctx, row._id),
          ctx.db.get("users", row.userId),
        ]);
        // Put together on read, so a corrected link or handle shows up without a rewrite.
        const text = post?.blurb
          ? composePost({
              slotKey,
              weekId: row.weekId,
              title: row.title,
              builderName: builder?.name ?? "Builder",
              xHandle: row.xHandle,
              teammateName: row.teammateName,
              teammate: row.teammate,
              blurb: post.blurb,
              demoUrl: row.demoUrl,
              repoUrl: row.repoUrl,
            })
          : null;
        return {
          slotKey,
          submissionId: row._id,
          text,
          length: text ? postLength(text) : 0,
          startedAt: post?.startedAt ?? null,
          error: post?.error ?? null,
        };
      }),
    );
  },
});

async function start(
  ctx: MutationCtx,
  submissionId: Id<"submissions">,
  post: Doc<"winnerPosts"> | null,
): Promise<boolean> {
  const startedAt = Date.now();
  if (post?.startedAt !== undefined && startedAt - post.startedAt < STUCK_AFTER_MS) return false;
  if (post) await ctx.db.patch("winnerPosts", post._id, { startedAt, error: undefined });
  else await ctx.db.insert("winnerPosts", { submissionId, startedAt });
  await ctx.scheduler.runAfter(0, internal.aiScanner.writeWinnerBlurb, {
    submissionId,
    startedAt,
    model: configuredModel(),
  });
  return true;
}

/** Writes or rewrites the post for one winner. The old text stays until the new one is ready. */
export const write = mutation({
  args: { submissionId: v.id("submissions") },
  returns: v.null(),
  handler: async (ctx, { submissionId }) => {
    await requireSuperAdmin(ctx);
    const row = await ctx.db.get("submissions", submissionId);
    if (!row || (!row.weeklyWinner && !row.grandWinner)) {
      throw new Error("Pick this entry as a winner first.");
    }
    await start(ctx, submissionId, await postFor(ctx, submissionId));
    return null;
  },
});

/** Backfill: writes a post for every picked winner that doesn't have one yet. */
export const writeMissing = mutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    // An app that won its week and the Grand Prize shares one row.
    const ids = new Set((await pickedWinners(ctx)).map(({ row }) => row._id));
    let started = 0;
    for (const id of ids) {
      const post = await postFor(ctx, id);
      if (post?.blurb) continue;
      if (await start(ctx, id, post)) started += 1;
    }
    return started;
  },
});

// --- Called by convex/aiScanner.ts ---

/** Public facts only. Scores, judge notes and flags must never reach a public post. */
export const getSource = internalQuery({
  args: { submissionId: v.id("submissions") },
  returns: v.union(
    v.null(),
    v.object({ title: v.string(), summary: v.string(), buildLog: v.union(v.string(), v.null()) }),
  ),
  handler: async (ctx, { submissionId }) => {
    const row = await ctx.db.get("submissions", submissionId);
    if (!row) return null;
    const review = await ctx.db
      .query("aiReviews")
      .withIndex("by_submissionId", (q) => q.eq("submissionId", submissionId))
      .unique();
    return { title: row.title, summary: row.summary, buildLog: review?.hackathonSummary ?? null };
  },
});

export const save = internalMutation({
  args: {
    submissionId: v.id("submissions"),
    startedAt: v.number(),
    blurb: v.optional(v.string()),
    error: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, { submissionId, startedAt, blurb, error }) => {
    const post = await postFor(ctx, submissionId);
    // A newer run owns the row now.
    if (!post || post.startedAt !== startedAt) return null;
    await ctx.db.patch("winnerPosts", post._id, {
      startedAt: undefined,
      error,
      ...(blurb ? { blurb } : {}),
    });
    return null;
  },
});
