import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import {
  LINKEDIN_PROFILE,
  WEEK_WINDOWS,
  X_HANDLE,
  cleanLinkedinUrl,
  cleanXHandle,
} from "./submissions";

// GitHub's own rules: letters, numbers and single hyphens, no hyphen at either end.
// Two characters minimum so a profile URL never collides with a stray one-letter path.
const USERNAME = /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){1,38}$/;
const USERNAME_MAX = 39;
const BACKFILL_BATCH = 100;

/** Lowercase slug for a username: "Jane Doe" becomes "jane-doe". */
export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, USERNAME_MAX)
    .replace(/-+$/, "");
}

async function usernameOwner(ctx: MutationCtx, username: string): Promise<Id<"users"> | null> {
  const row = await ctx.db
    .query("users")
    .withIndex("by_username", (q) => q.eq("username", username))
    .first();
  return row?._id ?? null;
}

/**
 * Gives a user the first free username built from `base`: the slug itself, then -2, -3
 * and so on. Does nothing if the user already has one, so it's safe to call on every sign-in.
 */
export async function assignUsername(ctx: MutationCtx, user: Doc<"users">): Promise<void> {
  if (user.username !== undefined) return;
  let base = slugify(user.githubLogin ?? user.name);
  if (!USERNAME.test(base)) base = "builder";
  for (let n = 1; n <= 50; n++) {
    const suffix = n === 1 ? "" : "-" + n;
    const candidate = base.slice(0, USERNAME_MAX - suffix.length).replace(/-+$/, "") + suffix;
    if ((await usernameOwner(ctx, candidate)) === null) {
      await ctx.db.patch("users", user._id, { username: candidate });
      return;
    }
  }
  // 50 people with the same name: fall back to a short random tail.
  const tail = Math.random().toString(36).slice(2, 8);
  await ctx.db.patch("users", user._id, { username: base.slice(0, 30) + "-" + tail });
}

/**
 * One-time fill for accounts made before profiles shipped. GitHub accounts go first so a
 * GitHub login is never taken by an earlier Google account's name slug.
 * Run: npx convex run profiles:backfillUsernames '{}'
 */
export const backfillUsernames = internalMutation({
  args: {
    pass: v.optional(v.union(v.literal("github"), v.literal("google"))),
    cursor: v.optional(v.union(v.string(), v.null())),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const pass = args.pass ?? "github";
    const page = await ctx.db
      .query("users")
      .paginate({ cursor: args.cursor ?? null, numItems: BACKFILL_BATCH });
    for (const user of page.page) {
      if (user.provider === pass) await assignUsername(ctx, user);
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.profiles.backfillUsernames, {
        pass,
        cursor: page.continueCursor,
      });
    } else if (pass === "github") {
      await ctx.scheduler.runAfter(0, internal.profiles.backfillUsernames, { pass: "google" });
    }
    return null;
  },
});

const projectValidator = v.object({
  id: v.id("submissions"),
  weekId: v.string(),
  title: v.string(),
  summary: v.string(),
  demoUrl: v.string(),
  repoUrl: v.string(),
  teammateName: v.union(v.string(), v.null()),
  teammate: v.union(v.string(), v.null()),
  stack: v.array(v.string()),
  screenshotUrl: v.union(v.string(), v.null()),
  videoUrl: v.union(v.string(), v.null()),
});

/**
 * Public profile for /profile/<username>. Approved projects only: pending and rejected
 * entries, emails and submission LinkedIn links never leave the server.
 */
export const byUsername = query({
  args: { username: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      username: v.string(),
      name: v.string(),
      avatarUrl: v.union(v.string(), v.null()),
      githubLogin: v.union(v.string(), v.null()),
      xHandle: v.union(v.string(), v.null()),
      linkedinUrl: v.union(v.string(), v.null()),
      isMe: v.boolean(),
      projects: v.array(projectValidator),
    }),
  ),
  handler: async (ctx, args) => {
    const username = args.username.trim().toLowerCase();
    if (!USERNAME.test(username)) return null;
    const user = await ctx.db
      .query("users")
      .withIndex("by_username", (q) => q.eq("username", username))
      .first();
    if (user === null) return null;

    // At most one row per week, so this is bounded by the number of weeks.
    const rows = await ctx.db
      .query("submissions")
      .withIndex("by_userId_and_weekId", (q) => q.eq("userId", user._id))
      .take(WEEK_WINDOWS.length);
    const weekOrder = WEEK_WINDOWS.map((w) => w.weekId);
    const approved = rows
      .filter((row) => row.status === "approved")
      .sort((a, b) => weekOrder.indexOf(a.weekId) - weekOrder.indexOf(b.weekId));

    const viewer = await getAuthUserId(ctx);
    return {
      username,
      name: user.name,
      avatarUrl: user.avatarUrl ?? null,
      githubLogin: user.githubLogin ?? null,
      xHandle: user.profileXHandle ?? null,
      linkedinUrl: user.profileLinkedinUrl ?? null,
      isMe: viewer === user._id,
      projects: await Promise.all(
        approved.map(async (row) => ({
          id: row._id,
          weekId: row.weekId,
          title: row.title,
          summary: row.summary,
          demoUrl: row.demoUrl,
          repoUrl: row.repoUrl,
          teammateName: row.teammateName ?? null,
          teammate: row.teammate ?? null,
          stack: row.stack ?? [],
          screenshotUrl:
            row.screenshotId !== undefined ? await ctx.storage.getUrl(row.screenshotId) : null,
          videoUrl: row.videoUrl ?? null,
        })),
      ),
    };
  },
});

/**
 * The signed-in builder's profile settings for the /profile form. The suggestions come
 * from their latest submission so they don't retype links; nothing is public until saved.
 */
export const mine = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      username: v.union(v.string(), v.null()),
      xHandle: v.union(v.string(), v.null()),
      linkedinUrl: v.union(v.string(), v.null()),
      suggestedXHandle: v.union(v.string(), v.null()),
      suggestedLinkedinUrl: v.union(v.string(), v.null()),
    }),
  ),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const user = await ctx.db.get("users", userId);
    if (user === null) return null;
    const rows = await ctx.db
      .query("submissions")
      .withIndex("by_userId_and_weekId", (q) => q.eq("userId", userId))
      .take(WEEK_WINDOWS.length);
    const latest = rows.sort((a, b) => b.updatedAt - a.updatedAt)[0];
    return {
      username: user.username ?? null,
      xHandle: user.profileXHandle ?? null,
      linkedinUrl: user.profileLinkedinUrl ?? null,
      suggestedXHandle: latest?.xHandle ?? null,
      suggestedLinkedinUrl: latest?.linkedinUrl ?? null,
    };
  },
});

/** Saves the caller's username, X handle and LinkedIn. Problems come back as a result. */
export const updateMine = mutation({
  args: {
    username: v.string(),
    xHandle: v.optional(v.string()),
    linkedinUrl: v.optional(v.string()),
  },
  returns: v.union(
    v.object({ status: v.literal("saved"), username: v.string() }),
    v.object({ status: v.literal("error"), message: v.string() }),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new Error("Sign in to edit your profile.");

    const username = args.username.trim().toLowerCase().replace(/^@+/, "");
    const xHandle = cleanXHandle(args.xHandle);
    const linkedinUrl = cleanLinkedinUrl(args.linkedinUrl);

    if (!USERNAME.test(username)) {
      return {
        status: "error" as const,
        message:
          "Your profile URL can use 2 to 39 letters, numbers and single hyphens, with no hyphen at the start or end.",
      };
    }
    if (xHandle.length > 0 && !X_HANDLE.test(xHandle)) {
      return {
        status: "error" as const,
        message: "Your X handle can only use letters, numbers and underscores, 15 at most.",
      };
    }
    if (linkedinUrl.length > 0 && !LINKEDIN_PROFILE.test(linkedinUrl)) {
      return {
        status: "error" as const,
        message: "Your LinkedIn has to be a profile link like https://www.linkedin.com/in/you.",
      };
    }
    const owner = await usernameOwner(ctx, username);
    if (owner !== null && owner !== userId) {
      return { status: "error" as const, message: "Someone already has that profile URL." };
    }

    await ctx.db.patch("users", userId, {
      username,
      profileXHandle: xHandle.length > 0 ? xHandle : undefined,
      profileLinkedinUrl: linkedinUrl.length > 0 ? linkedinUrl : undefined,
    });
    return { status: "saved" as const, username };
  },
});
