import { getAuthUserId } from "@convex-dev/auth/server";
import { Workpool } from "@convex-dev/workpool";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  env,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { WEEK_WINDOWS } from "./submissions";
import { requireSuperAdmin } from "./superAdmin";

const SUBMISSION_LIMIT = 300;
const FALLBACK_AI_MODEL = "anthropic/claude-sonnet-4-5";

const aiScanPool = new Workpool(components.workpool, {
  maxParallelism: 4,
});

export function configuredModel(): string {
  const value = env.AI_JUDGE_MODEL?.trim();
  return value ? value : FALLBACK_AI_MODEL;
}

async function requireAdmin(ctx: QueryCtx | MutationCtx): Promise<Id<"users">> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) throw new Error("Sign in first.");
  const user = await ctx.db.get("users", userId);
  if (user === null || user.isAdmin !== true) throw new Error("Admins only.");
  return userId;
}

async function emailFor(ctx: QueryCtx, userId: Id<"users">): Promise<string | null> {
  const contact = await ctx.db
    .query("userContacts")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .unique();
  return contact?.email ?? null;
}

const criteriaScoreValidator = v.object({
  score: v.number(),
  reason: v.string(),
});

const aiReviewPublicValidator = v.object({
  submissionId: v.id("submissions"),
  scannedSubmissionUpdatedAt: v.number(),
  status: v.union(
    v.literal("queued"),
    v.literal("running"),
    v.literal("completed"),
    v.literal("failed"),
  ),
  model: v.union(v.string(), v.null()),
  scannedAt: v.number(),
  error: v.union(v.string(), v.null()),
  repoStatus: v.union(
    v.literal("ok"),
    v.literal("not_found_or_private"),
    v.literal("error"),
    v.null(),
  ),
  liveUrlStatus: v.union(v.literal("ok"), v.literal("error"), v.literal("unknown"), v.null()),
  liveUrlCode: v.union(v.number(), v.null()),
  hasHackathonMd: v.boolean(),
  hackathonSummary: v.union(v.string(), v.null()),
  hasBeforeBuildBreakEntry: v.boolean(),
  earliestCommitAt: v.union(v.string(), v.null()),
  preEventWarning: v.boolean(),
  verifiedPartners: v.array(
    v.object({
      id: v.string(),
      kind: v.union(v.literal("app_code"), v.literal("build_tooling")),
    }),
  ),
  claimedButUnverified: v.array(v.string()),
  detectedButUnclaimed: v.array(v.string()),
  criteriaScores: v.union(
    v.object({
      stack: criteriaScoreValidator,
      idea: criteriaScoreValidator,
      submission: criteriaScoreValidator,
      quality: criteriaScoreValidator,
    }),
    v.null(),
  ),
  overallScore: v.union(v.number(), v.null()),
  summary: v.union(v.string(), v.null()),
  strengths: v.array(v.string()),
  redFlags: v.array(v.string()),
});

/** Admin judging overlay for a week: AI reviews, week recommendation, judge votes, publish state. */
export const getWeekJudgingData = query({
  args: { weekId: v.string() },
  returns: v.object({
    reviews: v.array(aiReviewPublicValidator),
    summary: v.union(
      v.object({
        recommendedSubmissionId: v.union(v.id("submissions"), v.null()),
        runnerUpIds: v.array(v.id("submissions")),
        rationale: v.union(v.string(), v.null()),
        model: v.union(v.string(), v.null()),
        generatedAt: v.union(v.number(), v.null()),
        submissionCount: v.number(),
        autoScanTriggeredAt: v.union(v.number(), v.null()),
      }),
      v.null(),
    ),
    votes: v.array(
      v.object({
        submissionId: v.id("submissions"),
        count: v.number(),
        myVote: v.boolean(),
        myNote: v.union(v.string(), v.null()),
        voters: v.array(
          v.object({
            judgeId: v.id("users"),
            name: v.string(),
            isYou: v.boolean(),
            votedAt: v.number(),
            note: v.union(v.string(), v.null()),
          }),
        ),
        // Same notes as in voters. Admin tabs opened before voters existed still read this.
        notes: v.array(
          v.object({
            judgeName: v.string(),
            note: v.string(),
          }),
        ),
      }),
    ),
    winnerPublished: v.boolean(),
    grandPublished: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const adminId = await requireAdmin(ctx);
    const [reviewRows, summaryRow, voteRows, weekPub, grandPub] = await Promise.all([
      ctx.db
        .query("aiReviews")
        .withIndex("by_weekId", (q) => q.eq("weekId", args.weekId))
        .take(SUBMISSION_LIMIT),
      ctx.db
        .query("weekAiSummaries")
        .withIndex("by_weekId", (q) => q.eq("weekId", args.weekId))
        .unique(),
      ctx.db
        .query("judgeVotes")
        .withIndex("by_weekId", (q) => q.eq("weekId", args.weekId))
        .take(1000),
      ctx.db
        .query("weekWinnerSettings")
        .withIndex("by_slotKey", (q) => q.eq("slotKey", args.weekId))
        .unique(),
      ctx.db
        .query("weekWinnerSettings")
        .withIndex("by_slotKey", (q) => q.eq("slotKey", "grand"))
        .unique(),
    ]);

    const reviews = reviewRows.map((row) => ({
      submissionId: row.submissionId,
      scannedSubmissionUpdatedAt: row.scannedSubmissionUpdatedAt,
      status: row.status,
      model: row.model ?? null,
      scannedAt: row.scannedAt,
      error: row.error ?? null,
      repoStatus: row.repoStatus ?? null,
      liveUrlStatus: row.liveUrlStatus ?? null,
      liveUrlCode: row.liveUrlCode ?? null,
      hasHackathonMd: row.hasHackathonMd === true,
      hackathonSummary: row.hackathonSummary ?? null,
      hasBeforeBuildBreakEntry: row.hasBeforeBuildBreakEntry === true,
      earliestCommitAt: row.earliestCommitAt ?? null,
      preEventWarning: row.preEventWarning === true,
      verifiedPartners: row.verifiedPartners ?? [],
      claimedButUnverified: row.claimedButUnverified ?? [],
      detectedButUnclaimed: row.detectedButUnclaimed ?? [],
      criteriaScores: row.criteriaScores ?? null,
      overallScore: row.overallScore ?? null,
      summary: row.summary ?? null,
      strengths: row.strengths ?? [],
      redFlags: row.redFlags ?? [],
    }));

    // Group judge votes by submission, with who cast each one.
    const judgeNameCache = new Map<Id<"users">, string>();
    const grouped = new Map<
      Id<"submissions">,
      {
        count: number;
        myVote: boolean;
        myNote: string | null;
        voters: Array<{ judgeId: Id<"users">; name: string; isYou: boolean; votedAt: number; note: string | null }>;
        notes: Array<{ judgeName: string; note: string }>;
      }
    >();
    for (const vote of voteRows) {
      let entry = grouped.get(vote.submissionId);
      if (!entry) {
        entry = { count: 0, myVote: false, myNote: null, voters: [], notes: [] };
        grouped.set(vote.submissionId, entry);
      }
      entry.count += 1;
      if (vote.judgeUserId === adminId) {
        entry.myVote = true;
        entry.myNote = vote.note ?? null;
      }
      let judgeName = judgeNameCache.get(vote.judgeUserId);
      if (!judgeName) {
        const judge = await ctx.db.get("users", vote.judgeUserId);
        judgeName = judge?.name ?? "Judge";
        judgeNameCache.set(vote.judgeUserId, judgeName);
      }
      const note = vote.note?.trim() || null;
      entry.voters.push({
        judgeId: vote.judgeUserId,
        name: judgeName,
        isYou: vote.judgeUserId === adminId,
        // updatedAt moves when a note is edited. This is when the vote was cast.
        votedAt: vote._creationTime,
        note,
      });
      if (note) entry.notes.push({ judgeName, note });
    }

    return {
      reviews,
      summary: summaryRow
        ? {
            recommendedSubmissionId: summaryRow.recommendedSubmissionId ?? null,
            runnerUpIds: summaryRow.runnerUpIds,
            rationale: summaryRow.rationale ?? null,
            model: summaryRow.model ?? null,
            generatedAt: summaryRow.generatedAt ?? null,
            submissionCount: summaryRow.submissionCount,
            autoScanTriggeredAt: summaryRow.autoScanTriggeredAt ?? null,
          }
        : null,
      votes: [...grouped.entries()].map(([submissionId, data]) => ({
        submissionId,
        ...data,
      })),
      winnerPublished: weekPub?.published === true,
      grandPublished: grandPub?.published === true,
    };
  },
});

/** Adds, updates, or removes the caller's +1 judge vote (and optional private note). */
export const toggleVote = mutation({
  args: {
    submissionId: v.id("submissions"),
    vote: v.boolean(),
    note: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const judgeUserId = await requireAdmin(ctx);
    const submission = await ctx.db.get("submissions", args.submissionId);
    if (!submission) throw new Error("Submission not found.");
    const existing = await ctx.db
      .query("judgeVotes")
      .withIndex("by_judgeUserId_and_submissionId", (q) =>
        q.eq("judgeUserId", judgeUserId).eq("submissionId", args.submissionId),
      )
      .unique();
    const cleanedNote = args.note?.trim().slice(0, 400);
    if (!args.vote) {
      if (existing) await ctx.db.delete("judgeVotes", existing._id);
      return null;
    }
    const now = Date.now();
    if (existing) {
      await ctx.db.patch("judgeVotes", existing._id, {
        note: cleanedNote || undefined,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("judgeVotes", {
        submissionId: args.submissionId,
        weekId: submission.weekId,
        judgeUserId,
        note: cleanedNote || undefined,
        updatedAt: now,
      });
    }
    return null;
  },
});

async function enqueueWeekScanInternal(
  ctx: MutationCtx,
  weekId: string,
  opts: { rescanAll: boolean; markAutoTriggered?: boolean },
): Promise<number> {
  const now = Date.now();
  const rows = await ctx.db
    .query("submissions")
    .withIndex("by_weekId", (q) => q.eq("weekId", weekId))
    .order("desc")
    .take(SUBMISSION_LIMIT);
  const targets = rows.filter((row) => row.status !== "rejected");

  const existingSummary = await ctx.db
    .query("weekAiSummaries")
    .withIndex("by_weekId", (q) => q.eq("weekId", weekId))
    .unique();
  if (existingSummary) {
    await ctx.db.patch("weekAiSummaries", existingSummary._id, {
      submissionCount: targets.length,
      ...(opts.markAutoTriggered ? { autoScanTriggeredAt: now } : {}),
    });
  } else {
    await ctx.db.insert("weekAiSummaries", {
      weekId,
      runnerUpIds: [],
      submissionCount: targets.length,
      ...(opts.markAutoTriggered ? { autoScanTriggeredAt: now } : {}),
    });
  }

  const model = configuredModel();
  let queued = 0;
  for (const row of targets) {
    const existingReview = await ctx.db
      .query("aiReviews")
      .withIndex("by_submissionId", (q) => q.eq("submissionId", row._id))
      .unique();
    if (
      !opts.rescanAll &&
      existingReview &&
      existingReview.status === "completed" &&
      existingReview.scannedSubmissionUpdatedAt === row.updatedAt
    ) {
      continue;
    }
    if (
      existingReview &&
      (existingReview.status === "queued" || existingReview.status === "running") &&
      now - existingReview.scannedAt < 5 * 60 * 1000
    ) {
      continue;
    }
    if (existingReview) {
      await ctx.db.patch("aiReviews", existingReview._id, {
        status: "queued",
        scannedSubmissionUpdatedAt: row.updatedAt,
        scannedAt: now,
        error: undefined,
      });
    } else {
      await ctx.db.insert("aiReviews", {
        submissionId: row._id,
        weekId: row.weekId,
        scannedSubmissionUpdatedAt: row.updatedAt,
        status: "queued",
        scannedAt: now,
      });
    }
    await aiScanPool.enqueueAction(
      ctx,
      internal.aiScanner.scanSubmission,
      { submissionId: row._id, weekId: row.weekId, model },
      {
        onComplete: internal.judging.onScanComplete,
        context: { weekId: row.weekId, model },
      },
    );
    queued += 1;
  }

  if (queued === 0 && targets.length > 0) {
    await ctx.scheduler.runAfter(0, internal.aiScanner.synthesizeWeekWinner, {
      weekId,
      model,
    });
  }
  return queued;
}

/** Queues AI scans for all non-rejected submissions in a week (skips up-to-date unless rescanAll). */
export const startWeekAiScan = mutation({
  args: { weekId: v.string(), rescanAll: v.optional(v.boolean()) },
  returns: v.object({ queued: v.number() }),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const queued = await enqueueWeekScanInternal(ctx, args.weekId, {
      rescanAll: args.rescanAll === true,
    });
    return { queued };
  },
});

/** Rescans a single submission via Workpool. */
export const rescanSubmission = mutation({
  args: { submissionId: v.id("submissions") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const row = await ctx.db.get("submissions", args.submissionId);
    if (!row) throw new Error("Submission not found.");
    const now = Date.now();
    const existing = await ctx.db
      .query("aiReviews")
      .withIndex("by_submissionId", (q) => q.eq("submissionId", row._id))
      .unique();
    if (existing) {
      await ctx.db.patch("aiReviews", existing._id, {
        status: "queued",
        scannedSubmissionUpdatedAt: row.updatedAt,
        scannedAt: now,
        error: undefined,
      });
    } else {
      await ctx.db.insert("aiReviews", {
        submissionId: row._id,
        weekId: row.weekId,
        scannedSubmissionUpdatedAt: row.updatedAt,
        status: "queued",
        scannedAt: now,
      });
    }
    const model = configuredModel();
    await aiScanPool.enqueueAction(
      ctx,
      internal.aiScanner.scanSubmission,
      { submissionId: row._id, weekId: row.weekId, model },
      {
        onComplete: internal.judging.onScanComplete,
        context: { weekId: row.weekId, model },
      },
    );
    return null;
  },
});

/** Re-runs the week-level AI winner synthesis using existing completed reviews. */
export const regenerateWeekAiPick = mutation({
  args: { weekId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await ctx.scheduler.runAfter(0, internal.aiScanner.synthesizeWeekWinner, {
      weekId: args.weekId,
      model: configuredModel(),
    });
    return null;
  },
});

/** Workpool completion callback: triggers week synthesis once the last queued/running job finishes. */
export const onScanComplete = internalMutation({
  args: {
    workId: v.string(),
    context: v.object({ weekId: v.string(), model: v.string() }),
    result: v.any(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const reviews = await ctx.db
      .query("aiReviews")
      .withIndex("by_weekId", (q) => q.eq("weekId", args.context.weekId))
      .take(SUBMISSION_LIMIT);
    const stillRunning = reviews.some(
      (r) => r.status === "queued" || r.status === "running",
    );
    if (!stillRunning && reviews.some((r) => r.status === "completed")) {
      await ctx.scheduler.runAfter(0, internal.aiScanner.synthesizeWeekWinner, {
        weekId: args.context.weekId,
        model: args.context.model,
      });
    }
    return null;
  },
});

/** Cron target: checks every closed week and auto-runs the AI scan once after closesAt. */
export const runDeadlineAutoScans = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    for (const window of WEEK_WINDOWS) {
      if (now < window.closesAt) continue;
      const summary = await ctx.db
        .query("weekAiSummaries")
        .withIndex("by_weekId", (q) => q.eq("weekId", window.weekId))
        .unique();
      if (summary?.autoScanTriggeredAt !== undefined) continue;
      await enqueueWeekScanInternal(ctx, window.weekId, {
        rescanAll: false,
        markAutoTriggered: true,
      });
    }
    return null;
  },
});

/** Returns all 6 winner slots (week-1..week-5 + grand) with full contact & fulfillment info for Admin > Winners. */
export const listWinners = query({
  args: {},
  returns: v.array(
    v.object({
      slotKey: v.string(),
      kind: v.union(v.literal("weekly"), v.literal("grand")),
      published: v.boolean(),
      publishedAt: v.union(v.number(), v.null()),
      winner: v.union(
        v.object({
          id: v.id("submissions"),
          weekId: v.string(),
          title: v.string(),
          summary: v.string(),
          demoUrl: v.string(),
          repoUrl: v.string(),
          screenshotUrl: v.union(v.string(), v.null()),
          videoUrl: v.union(v.string(), v.null()),
          stack: v.array(v.string()),
          builderName: v.string(),
          builderEmail: v.union(v.string(), v.null()),
          builderGithubLogin: v.union(v.string(), v.null()),
          xHandle: v.union(v.string(), v.null()),
          linkedinUrl: v.union(v.string(), v.null()),
          teammateName: v.union(v.string(), v.null()),
          teammateEmail: v.union(v.string(), v.null()),
          teammate: v.union(v.string(), v.null()),
          teammateLinkedinUrl: v.union(v.string(), v.null()),
          aiScore: v.union(v.number(), v.null()),
          aiSummary: v.union(v.string(), v.null()),
          hasHackathonMd: v.boolean(),
          verifiedPartners: v.array(v.string()),
          fulfillment: v.object({
            winnerNotifiedAt: v.union(v.number(), v.null()),
            convexPrizeSentAt: v.union(v.number(), v.null()),
            partnerCreditsSentAt: v.union(v.number(), v.null()),
            opsNotes: v.string(),
          }),
        }),
        v.null(),
      ),
    }),
  ),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const [settingsRows, weeklyRows, grandRows] = await Promise.all([
      ctx.db.query("weekWinnerSettings").take(20),
      ctx.db
        .query("submissions")
        .withIndex("by_weeklyWinner", (q) => q.eq("weeklyWinner", true))
        .take(20),
      ctx.db
        .query("submissions")
        .withIndex("by_grandWinner", (q) => q.eq("grandWinner", true))
        .take(5),
    ]);

    const settingsBySlot = new Map(settingsRows.map((s) => [s.slotKey, s]));
    const weeklyByWeek = new Map(weeklyRows.map((r) => [r.weekId, r]));
    const grandRow = grandRows[0] ?? null;

    const slots: Array<{ slotKey: string; kind: "weekly" | "grand" }> = [
      { slotKey: "week-1", kind: "weekly" },
      { slotKey: "week-2", kind: "weekly" },
      { slotKey: "week-3", kind: "weekly" },
      { slotKey: "week-4", kind: "weekly" },
      { slotKey: "week-5", kind: "weekly" },
      { slotKey: "grand", kind: "grand" },
    ];

    return await Promise.all(
      slots.map(async ({ slotKey, kind }) => {
        const setting = settingsBySlot.get(slotKey);
        const row = kind === "grand" ? grandRow : (weeklyByWeek.get(slotKey) ?? null);
        if (!row) {
          return {
            slotKey,
            kind,
            published: setting?.published === true,
            publishedAt: setting?.publishedAt ?? null,
            winner: null,
          };
        }
        const [builder, builderEmail, screenshotUrl, aiReview, fulfillment] = await Promise.all([
          ctx.db.get("users", row.userId),
          emailFor(ctx, row.userId),
          row.screenshotId !== undefined ? ctx.storage.getUrl(row.screenshotId) : Promise.resolve(null),
          ctx.db
            .query("aiReviews")
            .withIndex("by_submissionId", (q) => q.eq("submissionId", row._id))
            .unique(),
          ctx.db
            .query("winnerFulfillment")
            .withIndex("by_submissionId", (q) => q.eq("submissionId", row._id))
            .unique(),
        ]);

        return {
          slotKey,
          kind,
          published: setting?.published === true,
          publishedAt: setting?.publishedAt ?? null,
          winner: {
            id: row._id,
            weekId: row.weekId,
            title: row.title,
            summary: row.summary,
            demoUrl: row.demoUrl,
            repoUrl: row.repoUrl,
            screenshotUrl,
            videoUrl: row.videoUrl ?? null,
            stack: row.stack ?? [],
            builderName: builder?.name ?? "Builder",
            builderEmail,
            builderGithubLogin: builder?.githubLogin ?? null,
            xHandle: row.xHandle ?? null,
            linkedinUrl: row.linkedinUrl ?? null,
            teammateName: row.teammateName ?? null,
            teammateEmail: row.teammateEmail ?? null,
            teammate: row.teammate ?? null,
            teammateLinkedinUrl: row.teammateLinkedinUrl ?? null,
            aiScore: aiReview?.overallScore ?? null,
            aiSummary: aiReview?.summary ?? null,
            hasHackathonMd: aiReview?.hasHackathonMd === true,
            verifiedPartners: (aiReview?.verifiedPartners ?? []).map((p) => p.id),
            fulfillment: {
              winnerNotifiedAt: fulfillment?.winnerNotifiedAt ?? null,
              convexPrizeSentAt: fulfillment?.convexPrizeSentAt ?? null,
              partnerCreditsSentAt: fulfillment?.partnerCreditsSentAt ?? null,
              opsNotes: fulfillment?.opsNotes ?? "",
            },
          },
        };
      }),
    );
  },
});

/** Super-admin-only switch to publish or hide a week's winner (or Grand Prize) on /gallery. */
export const setWinnerPublished = mutation({
  args: { slotKey: v.string(), published: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await requireSuperAdmin(ctx);
    const valid = ["week-1", "week-2", "week-3", "week-4", "week-5", "grand"];
    if (!valid.includes(args.slotKey)) throw new Error("Invalid winner slot.");
    const existing = await ctx.db
      .query("weekWinnerSettings")
      .withIndex("by_slotKey", (q) => q.eq("slotKey", args.slotKey))
      .unique();
    const now = Date.now();
    if (existing) {
      await ctx.db.patch("weekWinnerSettings", existing._id, {
        published: args.published,
        publishedAt: args.published ? now : existing.publishedAt,
      });
    } else {
      await ctx.db.insert("weekWinnerSettings", {
        slotKey: args.slotKey,
        published: args.published,
        publishedAt: args.published ? now : undefined,
      });
    }
    return null;
  },
});

/** Updates prize delivery checkboxes and internal ops notes for a winning submission. */
export const updateWinnerFulfillment = mutation({
  args: {
    submissionId: v.id("submissions"),
    winnerNotified: v.optional(v.boolean()),
    convexPrizeSent: v.optional(v.boolean()),
    partnerCreditsSent: v.optional(v.boolean()),
    opsNotes: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const sub = await ctx.db.get("submissions", args.submissionId);
    if (!sub) throw new Error("Submission not found.");
    const existing = await ctx.db
      .query("winnerFulfillment")
      .withIndex("by_submissionId", (q) => q.eq("submissionId", args.submissionId))
      .unique();
    const now = Date.now();
    const patch = {
      ...(args.winnerNotified !== undefined
        ? { winnerNotifiedAt: args.winnerNotified ? existing?.winnerNotifiedAt ?? now : undefined }
        : {}),
      ...(args.convexPrizeSent !== undefined
        ? { convexPrizeSentAt: args.convexPrizeSent ? existing?.convexPrizeSentAt ?? now : undefined }
        : {}),
      ...(args.partnerCreditsSent !== undefined
        ? {
            partnerCreditsSentAt: args.partnerCreditsSent
              ? existing?.partnerCreditsSentAt ?? now
              : undefined,
          }
        : {}),
      ...(args.opsNotes !== undefined ? { opsNotes: args.opsNotes.slice(0, 1000) } : {}),
      updatedAt: now,
    };
    if (existing) {
      await ctx.db.patch("winnerFulfillment", existing._id, patch);
    } else {
      await ctx.db.insert("winnerFulfillment", {
        submissionId: args.submissionId,
        ...patch,
      });
    }
    return null;
  },
});

// --- Internal helpers called by convex/aiScanner.ts ---

export const getSubmissionForScan = internalQuery({
  args: { submissionId: v.id("submissions") },
  returns: v.union(
    v.null(),
    v.object({
      id: v.id("submissions"),
      weekId: v.string(),
      title: v.string(),
      summary: v.string(),
      demoUrl: v.string(),
      repoUrl: v.string(),
      stack: v.array(v.string()),
      updatedAt: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    const row = await ctx.db.get("submissions", args.submissionId);
    if (!row || row.status === "rejected") return null;
    return {
      id: row._id,
      weekId: row.weekId,
      title: row.title,
      summary: row.summary,
      demoUrl: row.demoUrl,
      repoUrl: row.repoUrl,
      stack: row.stack ?? [],
      updatedAt: row.updatedAt,
    };
  },
});

export const markScanRunning = internalMutation({
  args: { submissionId: v.id("submissions") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("aiReviews")
      .withIndex("by_submissionId", (q) => q.eq("submissionId", args.submissionId))
      .unique();
    if (existing) {
      await ctx.db.patch("aiReviews", existing._id, {
        status: "running",
        scannedAt: Date.now(),
      });
    }
    return null;
  },
});

export const saveScanResult = internalMutation({
  args: {
    submissionId: v.id("submissions"),
    weekId: v.string(),
    scannedSubmissionUpdatedAt: v.number(),
    status: v.union(v.literal("completed"), v.literal("failed")),
    model: v.optional(v.string()),
    error: v.optional(v.string()),
    repoStatus: v.optional(
      v.union(v.literal("ok"), v.literal("not_found_or_private"), v.literal("error")),
    ),
    liveUrlStatus: v.optional(
      v.union(v.literal("ok"), v.literal("error"), v.literal("unknown")),
    ),
    liveUrlCode: v.optional(v.number()),
    hasHackathonMd: v.optional(v.boolean()),
    hackathonSummary: v.optional(v.string()),
    hasBeforeBuildBreakEntry: v.optional(v.boolean()),
    earliestCommitAt: v.optional(v.string()),
    preEventWarning: v.optional(v.boolean()),
    verifiedPartners: v.optional(
      v.array(
        v.object({
          id: v.string(),
          kind: v.union(v.literal("app_code"), v.literal("build_tooling")),
        }),
      ),
    ),
    claimedButUnverified: v.optional(v.array(v.string())),
    detectedButUnclaimed: v.optional(v.array(v.string())),
    criteriaScores: v.optional(
      v.object({
        stack: criteriaScoreValidator,
        idea: criteriaScoreValidator,
        submission: criteriaScoreValidator,
        quality: criteriaScoreValidator,
      }),
    ),
    overallScore: v.optional(v.number()),
    summary: v.optional(v.string()),
    strengths: v.optional(v.array(v.string())),
    redFlags: v.optional(v.array(v.string())),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("aiReviews")
      .withIndex("by_submissionId", (q) => q.eq("submissionId", args.submissionId))
      .unique();
    const record = {
      ...args,
      scannedAt: Date.now(),
    };
    if (existing) {
      await ctx.db.patch("aiReviews", existing._id, record);
    } else {
      await ctx.db.insert("aiReviews", record);
    }
    return null;
  },
});

export const getCompletedReviewsForWeek = internalQuery({
  args: { weekId: v.string() },
  returns: v.array(
    v.object({
      submissionId: v.id("submissions"),
      title: v.string(),
      summary: v.string(),
      overallScore: v.number(),
      aiSummary: v.string(),
      verifiedPartners: v.array(v.string()),
      hasHackathonMd: v.boolean(),
      preEventWarning: v.boolean(),
      redFlags: v.array(v.string()),
      strengths: v.array(v.string()),
    }),
  ),
  handler: async (ctx, args) => {
    const reviews = await ctx.db
      .query("aiReviews")
      .withIndex("by_weekId", (q) => q.eq("weekId", args.weekId))
      .take(SUBMISSION_LIMIT);
    const completed = reviews
      .filter((r) => r.status === "completed" && typeof r.overallScore === "number")
      .sort((a, b) => (b.overallScore ?? 0) - (a.overallScore ?? 0))
      .slice(0, 12);

    const out = [];
    for (const review of completed) {
      const sub = await ctx.db.get("submissions", review.submissionId);
      if (!sub || sub.status === "rejected") continue;
      out.push({
        submissionId: review.submissionId,
        title: sub.title,
        summary: sub.summary,
        overallScore: review.overallScore ?? 0,
        aiSummary: review.summary ?? "",
        verifiedPartners: (review.verifiedPartners ?? []).map((p) => p.id),
        hasHackathonMd: review.hasHackathonMd === true,
        preEventWarning: review.preEventWarning === true,
        redFlags: review.redFlags ?? [],
        strengths: review.strengths ?? [],
      });
    }
    return out;
  },
});

export const saveWeekSummary = internalMutation({
  args: {
    weekId: v.string(),
    recommendedSubmissionId: v.optional(v.id("submissions")),
    runnerUpIds: v.array(v.id("submissions")),
    rationale: v.string(),
    model: v.string(),
    submissionCount: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("weekAiSummaries")
      .withIndex("by_weekId", (q) => q.eq("weekId", args.weekId))
      .unique();
    const now = Date.now();
    if (existing) {
      await ctx.db.patch("weekAiSummaries", existing._id, {
        recommendedSubmissionId: args.recommendedSubmissionId,
        runnerUpIds: args.runnerUpIds,
        rationale: args.rationale,
        model: args.model,
        generatedAt: now,
        submissionCount: args.submissionCount,
      });
    } else {
      await ctx.db.insert("weekAiSummaries", {
        weekId: args.weekId,
        recommendedSubmissionId: args.recommendedSubmissionId,
        runnerUpIds: args.runnerUpIds,
        rationale: args.rationale,
        model: args.model,
        generatedAt: now,
        submissionCount: args.submissionCount,
      });
    }
    return null;
  },
});
