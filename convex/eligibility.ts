import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { report, type Eligibility } from "./eligibilityModel";

export function approvalWindow(ctx: QueryCtx, weekId: string) {
  return ctx.db
    .query("galleryApproval")
    .withIndex("by_weekId", (q) => q.eq("weekId", weekId))
    .unique();
}

export async function enqueue(
  ctx: MutationCtx,
  id: Id<"submissions">,
  previous?: Eligibility,
  delay = 0,
) {
  const queuedAt = Math.max(Date.now(), (previous?.queuedAt ?? 0) + 1);
  await ctx.db.patch("submissions", id, { eligibility: { queuedAt } });
  await ctx.scheduler.runAfter(delay, internal.scan.run, { id, queuedAt });
}

const job = { id: v.id("submissions"), queuedAt: v.number() };

function current(row: Doc<"submissions"> | null, queuedAt: number) {
  return row?.eligibility?.queuedAt === queuedAt && !row.eligibility.result;
}

export const input = internalQuery({
  args: job,
  returns: v.union(
    v.null(),
    v.object({
      demoUrl: v.string(),
      repoUrl: v.string(),
      stack: v.array(v.string()),
    }),
  ),
  handler: async (ctx, args) => {
    const row = await ctx.db.get("submissions", args.id);
    if (!row || !current(row, args.queuedAt)) return null;
    return { demoUrl: row.demoUrl, repoUrl: row.repoUrl, stack: row.stack ?? [] };
  },
});

export const finish = internalMutation({
  args: { ...job, result: report },
  returns: v.null(),
  handler: async (ctx, { id, queuedAt, result }) => {
    // A newer edit or retry owns the row even if this action finishes last.
    const row = await ctx.db.get("submissions", id);
    if (row && current(row, queuedAt)) {
      let approve = false;
      // Only a builder save can opt in. Disabling deletes the window, invalidating in-flight jobs.
      if (
        row.status === "pending" &&
        row.approvalWindow &&
        !result.flags.length &&
        !result.incomplete.length &&
        result.evidence.length
      ) {
        const window = await ctx.db.get("galleryApproval", row.approvalWindow);
        if (window && window.weekId === row.weekId && row.updatedAt < window.closesAt) {
          const peers = await ctx.db
            .query("submissions")
            .withIndex("by_weekId", (q) => q.eq("weekId", row.weekId))
            .take(301);
          // Leave large weeks for judges if we cannot exclude duplicates in one read.
          approve =
            peers.length <= 300 &&
            duplicateFlags([row, ...peers.filter((peer) => peer._id !== id)])[0].length === 0;
        }
      }
      await ctx.db.patch("submissions", id, {
        approvalWindow: undefined,
        ...(approve ? { status: "approved" as const, autoApproved: true } : {}),
        eligibility: { queuedAt, result, finishedAt: Date.now() },
      });
    }
    return null;
  },
});

// Compute duplicates from the current week so a corrected link clears both flags.
export function duplicateFlags(rows: Pick<Doc<"submissions">, "demoUrl" | "repoUrl">[]) {
  const keys = rows.map(({ demoUrl, repoUrl }) => [
    demoUrl.replace(/\/$/, ""),
    repoUrl
      .toLowerCase()
      .replace(/\/$/, "")
      .replace(/\.git$/, ""),
  ]);
  const counts = new Map<string, number>();
  for (const pair of keys)
    pair.forEach((key, i) => {
      const id = i + key;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    });
  return keys.map((pair) =>
    ["Another entry uses this demo URL.", "Another entry uses this repository."].filter(
      (_, i) => (counts.get(i + pair[i]) ?? 0) > 1,
    ),
  );
}
