import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import {
  env,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { approvalWindow, enqueue } from "./eligibility";
import { cleanStack } from "./partnerStack";

// Week windows live on the server so a wrong browser clock can't open or extend a week.
// Pacific is UTC-8 for the whole event (Dec 14, 2026 to Jan 15, 2027), so the UTC values
// are fixed: weeks open Monday 9:00 AM PT, weeks 1 to 4 close at the end of Sunday PT,
// and week 5 closes Friday, January 15 at 5:00 PM PT.
export const WEEK_WINDOWS: Array<{ weekId: string; opensAt: number; closesAt: number }> = [
  { weekId: "week-1", opensAt: Date.UTC(2026, 11, 14, 17), closesAt: Date.UTC(2026, 11, 21, 8) },
  { weekId: "week-2", opensAt: Date.UTC(2026, 11, 21, 17), closesAt: Date.UTC(2026, 11, 28, 8) },
  { weekId: "week-3", opensAt: Date.UTC(2026, 11, 28, 17), closesAt: Date.UTC(2027, 0, 4, 8) },
  { weekId: "week-4", opensAt: Date.UTC(2027, 0, 4, 17), closesAt: Date.UTC(2027, 0, 11, 8) },
  { weekId: "week-5", opensAt: Date.UTC(2027, 0, 11, 17), closesAt: Date.UTC(2027, 0, 16, 1) },
];

const TITLE_MAX = 80;
const SUMMARY_MAX = 280;
const URL_MAX = 300;
const NAME_MAX = 80;
const SCREENSHOT_MAX_BYTES = 5 * 1024 * 1024;
const GALLERY_PAGE_LIMIT = 200;
const EMAIL_MAX = 200;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const X_HANDLE = /^[A-Za-z0-9_]{1,15}$/;
export const LINKEDIN_PROFILE = /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/in\/[^\s/?#]+\/?$/;
const GITHUB_REPO = /^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+\/?$/;

const statusValidator = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("rejected"),
);

function isWeekOpen(weekId: string, now: number): boolean {
  if (env.TEST_OPEN_WEEK !== undefined && env.TEST_OPEN_WEEK === weekId) return true;
  const window = WEEK_WINDOWS.find((w) => w.weekId === weekId);
  return window !== undefined && now >= window.opensAt && now < window.closesAt;
}

// Accepts "@name" or a pasted x.com / twitter.com profile link and keeps the handle.
export function cleanXHandle(value: string | undefined): string {
  return (value ?? "")
    .trim()
    .replace(/^https?:\/\/(www\.)?(x|twitter)\.com\//i, "")
    .replace(/[/?#].*$/, "")
    .replace(/^@+/, "");
}

// Accepts "linkedin.com/in/name" with or without the scheme, and drops tracking params.
export function cleanLinkedinUrl(value: string | undefined): string {
  const trimmed = (value ?? "").trim().replace(/[?#].*$/, "");
  if (trimmed.length === 0) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed.replace(/^http:/i, "https:");
  return "https://" + trimmed;
}

// Accepts "youtube.com/watch?v=..." with or without the scheme.
function cleanVideoUrl(value: string | undefined): string {
  const trimmed = (value ?? "").trim();
  if (trimmed.length === 0) return "";
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return trimmed.replace(/^http:/i, "https:");
  return "https://" + trimmed;
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** Week windows for the form. The server still decides what's open on every save. */
export const weekWindows = query({
  args: {},
  returns: v.object({
    weeks: v.array(
      v.object({ weekId: v.string(), opensAt: v.number(), closesAt: v.number() }),
    ),
    testOpenWeek: v.union(v.string(), v.null()),
  }),
  handler: async () => {
    return { weeks: WEEK_WINDOWS, testOpenWeek: env.TEST_OPEN_WEEK ?? null };
  },
});

/** Upload URL for a screenshot. Signed-in builders only. */
export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new Error("Sign in to upload a screenshot.");
    return await ctx.storage.generateUploadUrl();
  },
});

const saveResult = v.union(
  v.object({ status: v.literal("saved") }),
  v.object({ status: v.literal("error"), message: v.string() }),
);

/**
 * Creates or updates the caller's submission for one week.
 * Validation problems come back as a result, not a throw, so a rejected screenshot
 * can be deleted in the same transaction.
 */
export const upsertMySubmission = mutation({
  args: {
    weekId: v.string(),
    title: v.string(),
    summary: v.string(),
    demoUrl: v.string(),
    repoUrl: v.string(),
    xHandle: v.optional(v.string()),
    linkedinUrl: v.optional(v.string()),
    teammateName: v.optional(v.string()),
    teammate: v.optional(v.string()),
    teammateLinkedinUrl: v.optional(v.string()),
    teammateEmail: v.optional(v.string()),
    stack: v.optional(v.array(v.string())),
    screenshotId: v.optional(v.id("_storage")),
    videoUrl: v.optional(v.string()),
  },
  returns: saveResult,
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new Error("Sign in to submit.");

    const now = Date.now();
    const title = args.title.trim();
    const summary = args.summary.trim();
    const demoUrl = args.demoUrl.trim();
    const repoUrl = args.repoUrl.trim();
    const videoUrl = cleanVideoUrl(args.videoUrl);
    const xHandle = cleanXHandle(args.xHandle);
    const linkedinUrl = cleanLinkedinUrl(args.linkedinUrl);
    const teammateName = args.teammateName?.trim() ?? "";
    const teammate = cleanXHandle(args.teammate);
    const teammateLinkedinUrl = cleanLinkedinUrl(args.teammateLinkedinUrl);
    const teammateEmail = args.teammateEmail?.trim().toLowerCase() ?? "";
    const stack = cleanStack(args.stack);

    const existing = await ctx.db
      .query("submissions")
      .withIndex("by_userId_and_weekId", (q) =>
        q.eq("userId", userId).eq("weekId", args.weekId),
      )
      .unique();

    let problem: string | null = null;
    if (!isWeekOpen(args.weekId, now)) {
      problem = "That week isn't open for submissions.";
    } else if (title.length === 0 || title.length > TITLE_MAX) {
      problem = `Add an app name of ${TITLE_MAX} characters or fewer.`;
    } else if (summary.length === 0 || summary.length > SUMMARY_MAX) {
      problem = `Add a summary of ${SUMMARY_MAX} characters or fewer.`;
    } else if (demoUrl.length > URL_MAX || !isHttpsUrl(demoUrl)) {
      problem = "The live URL has to start with https://.";
    } else if (repoUrl.length > URL_MAX || !GITHUB_REPO.test(repoUrl)) {
      problem = "The repo has to be a public GitHub URL like https://github.com/you/app.";
    } else if (videoUrl.length > 0 && (videoUrl.length > URL_MAX || !isHttpsUrl(videoUrl))) {
      problem = "The demo video has to be a link that starts with https://.";
    } else if (xHandle.length > 0 && !X_HANDLE.test(xHandle)) {
      problem = "Your X handle can only use letters, numbers and underscores, 15 at most.";
    } else if (linkedinUrl.length > 0 && !LINKEDIN_PROFILE.test(linkedinUrl)) {
      problem = "Your LinkedIn has to be a profile link like https://www.linkedin.com/in/you.";
    } else if (teammateName.length > NAME_MAX) {
      problem = `Keep your teammate's name to ${NAME_MAX} characters or fewer.`;
    } else if (teammate.length > 0 && !X_HANDLE.test(teammate)) {
      problem = "Your teammate's X handle can only use letters, numbers and underscores.";
    } else if (teammateLinkedinUrl.length > 0 && !LINKEDIN_PROFILE.test(teammateLinkedinUrl)) {
      problem = "Your teammate's LinkedIn has to be a profile link like https://www.linkedin.com/in/them.";
    } else if (
      teammateEmail.length > 0 &&
      (teammateEmail.length > EMAIL_MAX || !EMAIL.test(teammateEmail))
    ) {
      problem = "Your teammate's email doesn't look right.";
    } else if (!stack.includes("convex")) {
      problem = "Confirm your app is built on Convex.";
    } else if (stack.length < 2) {
      problem = "Pick at least one partner you built with.";
    } else if (
      teammateName.length === 0 &&
      (teammate.length > 0 || teammateLinkedinUrl.length > 0 || teammateEmail.length > 0)
    ) {
      problem = "Add your teammate's name.";
    }

    const isNewScreenshot =
      args.screenshotId !== undefined && args.screenshotId !== existing?.screenshotId;
    if (problem === null && isNewScreenshot && args.screenshotId !== undefined) {
      const file = await ctx.db.system.get("_storage", args.screenshotId);
      if (file === null) {
        problem = "The image upload didn't finish. Try again.";
      } else if (!file.contentType?.startsWith("image/") || file.size > SCREENSHOT_MAX_BYTES) {
        problem = "The image has to be under 5 MB, like a PNG or JPG.";
      }
    }

    if (problem !== null) {
      // Don't keep a file the form just uploaded for a save that didn't happen.
      if (isNewScreenshot && args.screenshotId !== undefined) {
        const file = await ctx.db.system.get("_storage", args.screenshotId);
        if (file !== null) await ctx.storage.delete(args.screenshotId);
      }
      return { status: "error" as const, message: problem };
    }

    const window = await approvalWindow(ctx, args.weekId);
    const fields = {
      approvalWindow: window && now < window.closesAt ? window._id : undefined,
      autoApproved: undefined,
      title,
      summary,
      demoUrl,
      repoUrl,
      xHandle: xHandle.length > 0 ? xHandle : undefined,
      linkedinUrl: linkedinUrl.length > 0 ? linkedinUrl : undefined,
      teammateName: teammateName.length > 0 ? teammateName : undefined,
      teammate: teammate.length > 0 ? teammate : undefined,
      teammateLinkedinUrl: teammateLinkedinUrl.length > 0 ? teammateLinkedinUrl : undefined,
      teammateEmail: teammateEmail.length > 0 ? teammateEmail : undefined,
      stack,
      screenshotId: args.screenshotId,
      videoUrl: videoUrl.length > 0 ? videoUrl : undefined,
      // Every save goes back to review, so an approved card can't be swapped afterwards.
      status: "pending" as const,
      updatedAt: now,
    };

    let id: Id<"submissions">;
    if (existing === null) {
      id = await ctx.db.insert("submissions", {
        userId,
        weekId: args.weekId,
        createdAt: now,
        ...fields,
      });
    } else {
      if (existing.screenshotId !== undefined && existing.screenshotId !== args.screenshotId) {
        await ctx.storage.delete(existing.screenshotId);
      }
      id = existing._id;
      // An edit goes back to review, and a pick needs an approved entry, so clear picks too.
      await ctx.db.patch("submissions", existing._id, {
        ...fields,
        rejectionReason: undefined,
        weeklyWinner: false,
        grandWinner: false,
      });
    }
    // Coalesce rapid edits before contacting the demo or GitHub.
    const lastCheck = existing?.eligibility?.queuedAt ?? 0;
    await enqueue(ctx, id, existing?.eligibility, Math.max(5000, lastCheck + 60000 - now));
    return { status: "saved" as const };
  },
});

/** Removes the caller's own submission for a week while that week is still open. */
export const deleteMySubmission = mutation({
  args: { weekId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new Error("Sign in first.");
    if (!isWeekOpen(args.weekId, Date.now())) {
      throw new Error("That week is closed.");
    }
    const existing = await ctx.db
      .query("submissions")
      .withIndex("by_userId_and_weekId", (q) =>
        q.eq("userId", userId).eq("weekId", args.weekId),
      )
      .unique();
    if (existing === null) return null;
    if (existing.screenshotId !== undefined) {
      await ctx.storage.delete(existing.screenshotId);
    }
    await ctx.db.delete("submissions", existing._id);
    return null;
  },
});

/** The signed-in builder's own submissions, with review status, for /profile. */
export const mySubmissions = query({
  args: {},
  returns: v.array(
    v.object({
      weekId: v.string(),
      title: v.string(),
      summary: v.string(),
      demoUrl: v.string(),
      repoUrl: v.string(),
      xHandle: v.union(v.string(), v.null()),
      linkedinUrl: v.union(v.string(), v.null()),
      teammateName: v.union(v.string(), v.null()),
      teammate: v.union(v.string(), v.null()),
      teammateLinkedinUrl: v.union(v.string(), v.null()),
      teammateEmail: v.union(v.string(), v.null()),
      stack: v.array(v.string()),
      screenshotId: v.union(v.id("_storage"), v.null()),
      screenshotUrl: v.union(v.string(), v.null()),
      videoUrl: v.union(v.string(), v.null()),
      status: statusValidator,
      updatedAt: v.number(),
    }),
  ),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return [];
    // At most one row per week, so this is bounded by the number of weeks.
    const rows = await ctx.db
      .query("submissions")
      .withIndex("by_userId_and_weekId", (q) => q.eq("userId", userId))
      .take(WEEK_WINDOWS.length);
    return await Promise.all(
      rows.map(async (row) => ({
        weekId: row.weekId,
        title: row.title,
        summary: row.summary,
        demoUrl: row.demoUrl,
        repoUrl: row.repoUrl,
        xHandle: row.xHandle ?? null,
        linkedinUrl: row.linkedinUrl ?? null,
        teammateName: row.teammateName ?? null,
        teammate: row.teammate ?? null,
        teammateLinkedinUrl: row.teammateLinkedinUrl ?? null,
        teammateEmail: row.teammateEmail ?? null,
        stack: row.stack ?? [],
        screenshotId: row.screenshotId ?? null,
        screenshotUrl:
          row.screenshotId !== undefined ? await ctx.storage.getUrl(row.screenshotId) : null,
        videoUrl: row.videoUrl ?? null,
        status: row.status,
        updatedAt: row.updatedAt,
      })),
    );
  },
});

// Only needed when the gallery reaches its card limit.
export const approvedCount = query({
  args: { weekId: v.string() },
  returns: v.number(),
  handler: async (ctx, { weekId }) => {
    const entries = ctx.db.query("submissions")
      .withIndex("by_weekId_and_status", q => q.eq("weekId", weekId).eq("status", "approved"));
    let count = 0;
    for await (const _entry of entries) count++;
    return count;
  },
});

/** Public gallery cards for one week. Approved rows and public fields only. */
export const listByWeek = query({
  args: { weekId: v.string() },
  returns: v.array(
    v.object({
      id: v.id("submissions"),
      title: v.string(),
      summary: v.string(),
      demoUrl: v.string(),
      repoUrl: v.string(),
      xHandle: v.union(v.string(), v.null()),
      teammateName: v.union(v.string(), v.null()),
      teammate: v.union(v.string(), v.null()),
      stack: v.array(v.string()),
      screenshotUrl: v.union(v.string(), v.null()),
      videoUrl: v.union(v.string(), v.null()),
      builderName: v.string(),
      builderAvatarUrl: v.union(v.string(), v.null()),
      builderGithubLogin: v.union(v.string(), v.null()),
      builderUsername: v.union(v.string(), v.null()),
      isWeeklyWinner: v.boolean(),
      isGrandWinner: v.boolean(),
      createdAt: v.number(),
      updatedAt: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    const [rows, weekPub, grandPub] = await Promise.all([
      ctx.db
        .query("submissions")
        .withIndex("by_weekId_and_status", (q) =>
          q.eq("weekId", args.weekId).eq("status", "approved"),
        )
        .take(GALLERY_PAGE_LIMIT),
      ctx.db
        .query("weekWinnerSettings")
        .withIndex("by_slotKey", (q) => q.eq("slotKey", args.weekId))
        .unique(),
      ctx.db
        .query("weekWinnerSettings")
        .withIndex("by_slotKey", (q) => q.eq("slotKey", "grand"))
        .unique(),
    ]);
    const showWeekly = weekPub?.published === true;
    const showGrand = grandPub?.published === true;
    const cards = await Promise.all(
      rows.map(async (row) => {
        const builder = await ctx.db.get("users", row.userId);
        return {
          id: row._id,
          title: row.title,
          summary: row.summary,
          demoUrl: row.demoUrl,
          repoUrl: row.repoUrl,
          xHandle: row.xHandle ?? null,
          teammateName: row.teammateName ?? null,
          teammate: row.teammate ?? null,
          stack: row.stack ?? [],
          screenshotUrl:
            row.screenshotId !== undefined ? await ctx.storage.getUrl(row.screenshotId) : null,
          videoUrl: row.videoUrl ?? null,
          builderName: builder?.name ?? "Builder",
          builderAvatarUrl: builder?.avatarUrl ?? null,
          builderGithubLogin: builder?.githubLogin ?? null,
          builderUsername: builder?.username ?? null,
          isWeeklyWinner: showWeekly && row.weeklyWinner === true,
          isGrandWinner: showGrand && row.grandWinner === true,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        };
      }),
    );
    // Pin published winners to the top of the week grid.
    return cards.sort((a, b) => {
      const aRank = (a.isGrandWinner ? 2 : 0) + (a.isWeeklyWinner ? 1 : 0);
      const bRank = (b.isGrandWinner ? 2 : 0) + (b.isWeeklyWinner ? 1 : 0);
      return bRank - aRank;
    });
  },
});

/** Public list of published winners across all weeks and Grand Prize. */
export const listPublishedWinners = query({
  args: {},
  returns: v.array(
    v.object({
      slotKey: v.string(),
      weekId: v.string(),
      kind: v.union(v.literal("weekly"), v.literal("grand")),
      id: v.id("submissions"),
      title: v.string(),
      summary: v.string(),
      demoUrl: v.string(),
      repoUrl: v.string(),
      xHandle: v.union(v.string(), v.null()),
      teammateName: v.union(v.string(), v.null()),
      teammate: v.union(v.string(), v.null()),
      stack: v.array(v.string()),
      screenshotUrl: v.union(v.string(), v.null()),
      videoUrl: v.union(v.string(), v.null()),
      builderName: v.string(),
      builderAvatarUrl: v.union(v.string(), v.null()),
      builderGithubLogin: v.union(v.string(), v.null()),
      builderUsername: v.union(v.string(), v.null()),
    }),
  ),
  handler: async (ctx) => {
    const settings = await ctx.db.query("weekWinnerSettings").take(20);
    const publishedSlots = new Set(
      settings.filter((s) => s.published === true).map((s) => s.slotKey),
    );
    if (publishedSlots.size === 0) return [];

    const [weeklyRows, grandRows] = await Promise.all([
      ctx.db
        .query("submissions")
        .withIndex("by_weeklyWinner", (q) => q.eq("weeklyWinner", true))
        .take(20),
      ctx.db
        .query("submissions")
        .withIndex("by_grandWinner", (q) => q.eq("grandWinner", true))
        .take(5),
    ]);

    const entries: Array<{
      slotKey: string;
      kind: "weekly" | "grand";
      row: (typeof weeklyRows)[number];
    }> = [];

    for (const row of grandRows) {
      if (row.status === "approved" && publishedSlots.has("grand")) {
        entries.push({ slotKey: "grand", kind: "grand", row });
      }
    }
    for (const row of weeklyRows) {
      if (row.status === "approved" && publishedSlots.has(row.weekId)) {
        entries.push({ slotKey: row.weekId, kind: "weekly", row });
      }
    }

    const hydrated = await Promise.all(
      entries.map(async ({ slotKey, kind, row }) => {
        const builder = await ctx.db.get("users", row.userId);
        return {
          slotKey,
          weekId: row.weekId,
          kind,
          id: row._id,
          title: row.title,
          summary: row.summary,
          demoUrl: row.demoUrl,
          repoUrl: row.repoUrl,
          xHandle: row.xHandle ?? null,
          teammateName: row.teammateName ?? null,
          teammate: row.teammate ?? null,
          stack: row.stack ?? [],
          screenshotUrl:
            row.screenshotId !== undefined ? await ctx.storage.getUrl(row.screenshotId) : null,
          videoUrl: row.videoUrl ?? null,
          builderName: builder?.name ?? "Builder",
          builderAvatarUrl: builder?.avatarUrl ?? null,
          builderGithubLogin: builder?.githubLogin ?? null,
          builderUsername: builder?.username ?? null,
        };
      }),
    );

    const order = ["grand", "week-1", "week-2", "week-3", "week-4", "week-5"];
    return hydrated.sort((a, b) => order.indexOf(a.slotKey) - order.indexOf(b.slotKey));
  },
});

/** Review queue for judges. Run from the Convex dashboard. */
export const listPending = internalQuery({
  args: {},
  returns: v.array(
    v.object({
      id: v.id("submissions"),
      weekId: v.string(),
      title: v.string(),
      demoUrl: v.string(),
      repoUrl: v.string(),
      updatedAt: v.number(),
    }),
  ),
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("submissions")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      .take(100);
    return rows.map((row) => ({
      id: row._id,
      weekId: row.weekId,
      title: row.title,
      demoUrl: row.demoUrl,
      repoUrl: row.repoUrl,
      updatedAt: row.updatedAt,
    }));
  },
});

/** Approves or rejects a submission. Internal: run from the Convex dashboard or CLI. */
export const setStatus = internalMutation({
  args: { id: v.id("submissions"), status: statusValidator },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch("submissions", args.id, {
      status: args.status,
      approvalWindow: undefined,
      autoApproved: undefined,
      ...(args.status !== "rejected" && { rejectionReason: undefined }),
    });
    return null;
  },
});
