import { eligibility } from "./eligibilityModel";
import { WEEK_WINDOWS } from "./submissions";
import { approvalWindow, duplicateFlags, enqueue } from "./eligibility";
import { earlierEntries, repeat, repeatFinder } from "./repeats";
import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { requireSuperAdmin } from "./superAdmin";

const USER_LIST_LIMIT = 500;
const SEARCH_LIMIT = 50;
const SUBMISSION_LIST_LIMIT = 300;

const statusValidator = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("rejected"),
);

// Every function in this file and analytics:getStats call this first. Identity comes from the session only.
export async function requireAdmin(ctx: QueryCtx | MutationCtx): Promise<Id<"users">> {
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

function wordMatcher(term: string) {
  const words = (value: string) => value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const tokens = words(term);
  if (!tokens.length || tokens.length > 16) return null;

  // Convex ranks partial matches too. Require every word for a person lookup.
  return (value: string) => {
    const parts = words(value);
    return tokens.every((token, i) =>
      parts.some((part) => i === tokens.length - 1 ? part.startsWith(token) : part === token),
    );
  };
}

// Search the private contacts separately so email stays off public-facing profiles.
async function searchUsers(ctx: QueryCtx, term: string, matchesTerm: (value: string) => boolean) {
  const [names, logins, contacts] = await Promise.all([
    ctx.db.query("users")
      .withSearchIndex("search_name", (q) => q.search("name", term))
      .take(SEARCH_LIMIT),
    ctx.db.query("users")
      .withSearchIndex("search_githubLogin", (q) => q.search("githubLogin", term))
      .take(SEARCH_LIMIT),
    ctx.db.query("userContacts")
      .withSearchIndex("search_email", (q) => q.search("email", term))
      .take(SEARCH_LIMIT),
  ]);

  const profiles = [
    ...names.filter((user) => matchesTerm(user.name)),
    ...logins.filter((user) => matchesTerm(user.githubLogin ?? "")),
  ];
  const matches = new Map(profiles.map((user) => [user._id, user]));
  const missing = contacts.filter(
    (contact) => !matches.has(contact.userId) && matchesTerm(contact.email),
  );
  const users = await Promise.all(missing.map(({ userId }) => ctx.db.get("users", userId)));
  for (const user of users) {
    if (user) matches.set(user._id, user);
  }
  return [...matches.values()];
}

/** Newest accounts by default, or matching accounts across the whole directory. */
export const listUsers = query({
  args: { search: v.optional(v.string()), adminsOnly: v.optional(v.boolean()) },
  returns: v.array(
    v.object({
      id: v.id("users"),
      name: v.string(),
      avatarUrl: v.union(v.string(), v.null()),
      githubLogin: v.union(v.string(), v.null()),
      provider: v.union(v.literal("github"), v.literal("google")),
      email: v.union(v.string(), v.null()),
      isAdmin: v.boolean(),
      isYou: v.boolean(),
      createdAt: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    const adminId = await requireAdmin(ctx);
    const text = args.search?.trim();
    const term = text?.replace(/^@/, "").trim() ?? "";
    const matches = wordMatcher(term);
    if (text && !matches) return [];

    // Select admins before applying limits so other accounts cannot crowd them out.
    const directory = ctx.db.query("users");
    const users = args.adminsOnly
      ? await directory.withIndex("by_isAdmin", (q) => q.eq("isAdmin", true))
          .order("desc").take(USER_LIST_LIMIT)
      : matches
        ? await searchUsers(ctx, term, matches)
        : await directory.order("desc").take(USER_LIST_LIMIT);
    const rows = await Promise.all(
      users.map(async (user) => ({
        id: user._id,
        name: user.name,
        avatarUrl: user.avatarUrl ?? null,
        githubLogin: user.githubLogin ?? null,
        provider: user.provider,
        email: await emailFor(ctx, user._id),
        isAdmin: user.isAdmin === true,
        isYou: user._id === adminId,
        createdAt: user.createdAt,
      })),
    );
    if (!args.adminsOnly || !matches) return rows;
    return rows.filter((user) =>
      matches(user.name) || matches(user.githubLogin ?? "") || matches(user.email ?? ""),
    );
  },
});

/** Makes a signed-in user an admin (a judge), or takes it away. */
export const setAdmin = mutation({
  args: { userId: v.id("users"), isAdmin: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const adminId = await requireAdmin(ctx);
    // Judges review and pick winners. Only a super admin decides who is a judge.
    await requireSuperAdmin(ctx);
    // Stops the last person in the room from locking everyone out by accident.
    if (args.userId === adminId && !args.isAdmin) {
      throw new Error("You can't remove your own admin access.");
    }
    const target = await ctx.db.get("users", args.userId);
    if (target === null) throw new Error("That user no longer exists.");
    await ctx.db.patch("users", args.userId, { isAdmin: args.isAdmin });
    return null;
  },
});

/** Every submission for a week, any status, for review and judging. */
export const listSubmissions = query({
  args: { weekId: v.string() },
  returns: v.array(
    v.object({
      id: v.id("submissions"),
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
      screenshotUrl: v.union(v.string(), v.null()),
      videoUrl: v.union(v.string(), v.null()),
      status: statusValidator,
      autoApproved: v.optional(v.boolean()),
      eligibility: v.optional(eligibility),
      duplicates: v.array(v.string()),
      repeat: v.union(repeat, v.null()),
      rejectionReason: v.optional(v.string()),
      weeklyWinner: v.boolean(),
      grandWinner: v.boolean(),
      builderName: v.string(),
      builderEmail: v.union(v.string(), v.null()),
      builderGithubLogin: v.union(v.string(), v.null()),
      createdAt: v.number(),
      updatedAt: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const rows = await ctx.db
      .query("submissions")
      .withIndex("by_weekId", (q) => q.eq("weekId", args.weekId))
      .order("desc")
      .take(SUBMISSION_LIST_LIMIT);
    const duplicates = duplicateFlags(rows);
    const findRepeat = repeatFinder(await earlierEntries(ctx, args.weekId));
    return await Promise.all(
      rows.map(async (row, index) => {
        const builder = await ctx.db.get("users", row.userId);
        return {
          id: row._id,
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
          screenshotUrl:
            row.screenshotId !== undefined ? await ctx.storage.getUrl(row.screenshotId) : null,
          videoUrl: row.videoUrl ?? null,
          status: row.status,
          autoApproved: row.autoApproved,
          eligibility: row.eligibility,
          duplicates: duplicates[index],
          repeat: findRepeat(row),
          rejectionReason: row.rejectionReason,
          weeklyWinner: row.weeklyWinner === true,
          grandWinner: row.grandWinner === true,
          builderName: builder?.name ?? "Builder",
          builderEmail: await emailFor(ctx, row.userId),
          builderGithubLogin: builder?.githubLogin ?? null,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        };
      }),
    );
  },
});

/** Approves or rejects a submission. Approved ones show in the public gallery. */
export const setSubmissionStatus = mutation({
  args: {
    id: v.id("submissions"),
    status: statusValidator,
    rejectionReason: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const row = await ctx.db.get("submissions", args.id);
    if (row === null) throw new Error("That submission no longer exists.");
    const rejectionReason = args.status === "rejected" ? args.rejectionReason?.trim() : undefined;
    if (args.status === "rejected" && (!rejectionReason || rejectionReason.length > 500)) {
      throw new Error("Enter a rejection reason of 1 to 500 characters.");
    }
    if (row.status === args.status && row.rejectionReason === rejectionReason) return null;
    await ctx.db.patch("submissions", args.id, { status: args.status, rejectionReason, approvalWindow: undefined, autoApproved: undefined });
    return null;
  },
});

/**
 * Picks or clears a winner. One weekly winner per week and one grand prize winner
 * overall, so picking a new one clears the old one in the same transaction.
 */
export const setWinner = mutation({
  args: {
    id: v.id("submissions"),
    kind: v.union(v.literal("weekly"), v.literal("grand")),
    value: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const row = await ctx.db.get("submissions", args.id);
    if (row === null) throw new Error("That submission no longer exists.");
    if (args.value && row.status !== "approved") {
      throw new Error("Approve the submission before picking it as a winner.");
    }

    if (args.kind === "weekly") {
      if (args.value) {
        // The same app cannot win two weekly prizes, though it stays eligible for the Grand Prize.
        const normRepo = row.repoUrl.trim().toLowerCase().replace(/\/+$/, "").replace(/\.git$/i, "");
        const priorWeeklyWinners = await ctx.db
          .query("submissions")
          .withIndex("by_weeklyWinner", (q) => q.eq("weeklyWinner", true))
          .take(20);
        for (const winner of priorWeeklyWinners) {
          if (winner._id === row._id || winner.weekId === row.weekId) continue;
          const winnerRepo = winner.repoUrl
            .trim()
            .toLowerCase()
            .replace(/\/+$/, "")
            .replace(/\.git$/i, "");
          if (winnerRepo === normRepo) {
            throw new Error(
              `This repo already won ${winner.weekId}. The same app cannot win two weekly prizes, though it remains eligible for the Grand Prize.`,
            );
          }
        }
        const sameWeek = await ctx.db
          .query("submissions")
          .withIndex("by_weekId", (q) => q.eq("weekId", row.weekId))
          .take(SUBMISSION_LIST_LIMIT);
        for (const other of sameWeek) {
          if (other._id !== row._id && other.weeklyWinner === true) {
            await ctx.db.patch("submissions", other._id, { weeklyWinner: false });
          }
        }
      }
      await ctx.db.patch("submissions", args.id, { weeklyWinner: args.value });
      return null;
    }

    if (args.value) {
      // The event has five weeks, so scanning by week keeps every read on an index.
      for (const weekId of ["week-1", "week-2", "week-3", "week-4", "week-5"]) {
        const rows = await ctx.db
          .query("submissions")
          .withIndex("by_weekId", (q) => q.eq("weekId", weekId))
          .take(SUBMISSION_LIST_LIMIT);
        for (const other of rows) {
          if (other._id !== row._id && other.grandWinner === true) {
            await ctx.db.patch("submissions", other._id, { grandWinner: false });
          }
        }
      }
    }
    await ctx.db.patch("submissions", args.id, { grandWinner: args.value });
    return null;
  },
});

export const checkEligibility = mutation({
  args: { weekId: v.string(), id: v.optional(v.id("submissions")) },
  returns: v.null(),
  handler: async (ctx, { weekId, id }) => {
    await requireAdmin(ctx);
    const rows = id ? [await ctx.db.get("submissions", id)] : await ctx.db
      .query("submissions").withIndex("by_weekId", q => q.eq("weekId", weekId))
      .order("desc").take(SUBMISSION_LIST_LIMIT);
    let delay = 0;
    for (const row of rows) {
      if (!row || row.weekId !== weekId) continue;
      const scan = row.eligibility;
      // The weekly batch also picks up results saved before checks were listed one by one.
      if (!id && (row.status !== "pending" || (scan && (!scan.result || scan.result.checks)))) continue;
      if (scan && !scan.result && Date.now() - scan.queuedAt < 600000) continue;
      if (row.approvalWindow) await ctx.db.patch("submissions", row._id, { approvalWindow: undefined });
      await enqueue(ctx, row._id, scan, delay);
      delay += 1500;
    }
    return null;
  },
});

export const autoApproval = query({
  args: { weekId: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { weekId }) => {
    await requireAdmin(ctx);
    return (await approvalWindow(ctx, weekId)) !== null;
  },
});

export const setAutoApproval = mutation({
  args: { weekId: v.string(), enabled: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { weekId, enabled }) => {
    await requireAdmin(ctx);
    await requireSuperAdmin(ctx);
    const current = await approvalWindow(ctx, weekId);
    if (enabled === !!current) return null;
    if (current) {
      await ctx.db.delete("galleryApproval", current._id);
    } else {
      const week = WEEK_WINDOWS.find(w => w.weekId === weekId);
      const now = Date.now();
      if (!week || now < week.opensAt || now >= week.closesAt) throw new Error("Week closed.");
      await ctx.db.insert("galleryApproval", { weekId, closesAt: week.closesAt });
    }
    return null;
  },
});
