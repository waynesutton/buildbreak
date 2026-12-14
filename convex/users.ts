import { getAuthUserId } from "@convex-dev/auth/server";
import { vGithubProfile } from "@convex-dev/auth/methods/github/server";
import { vGoogleProfile } from "@convex-dev/auth/methods/google/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { env, internalMutation, query, type MutationCtx } from "./_generated/server";

const NAME_MAX = 80;

const vMethod = v.union(
  v.object({ name: v.literal("github"), profile: vGithubProfile }),
  v.object({ name: v.literal("google"), profile: vGoogleProfile }),
);

function isBootstrapAdmin(email: string | undefined, emailVerified: boolean): boolean {
  // Only an address the provider verified can claim admin, or anyone could type one in.
  if (email === undefined || !emailVerified) return false;
  const allowed = (env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0);
  return allowed.includes(email.toLowerCase());
}

// Stores the email in userContacts (never on the users row) and promotes listed admins.
async function syncContactAndAdmin(
  ctx: MutationCtx,
  userId: Id<"users">,
  email: string | undefined,
  emailVerified: boolean,
) {
  if (email !== undefined) {
    const existing = await ctx.db
      .query("userContacts")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .unique();
    if (existing === null) {
      await ctx.db.insert("userContacts", { userId, email, emailVerified });
    } else if (existing.email !== email || existing.emailVerified !== emailVerified) {
      await ctx.db.patch("userContacts", existing._id, { email, emailVerified });
    }
  }
  if (isBootstrapAdmin(email, emailVerified)) {
    const user = await ctx.db.get("users", userId);
    if (user !== null && user.isAdmin !== true) {
      await ctx.db.patch("users", userId, { isAdmin: true });
    }
  }
}

/**
 * Creates the users row the first time an account signs in.
 * Only fields the gallery shows go on the row. Email goes to userContacts.
 */
export const createUser = internalMutation({
  args: { method: vMethod },
  returns: v.id("users"),
  handler: async (ctx, args) => {
    const createdAt = Date.now();
    const { profile } = args.method;
    const userId =
      args.method.name === "github"
        ? await ctx.db.insert("users", {
            name: (args.method.profile.name ?? args.method.profile.login).slice(0, NAME_MAX),
            avatarUrl: args.method.profile.avatarUrl,
            githubLogin: args.method.profile.login,
            provider: "github",
            createdAt,
          })
        : await ctx.db.insert("users", {
            name: (args.method.profile.name ?? "Builder").slice(0, NAME_MAX),
            avatarUrl: args.method.profile.picture,
            provider: "google",
            createdAt,
          });
    await syncContactAndAdmin(ctx, userId, profile.email, profile.emailVerified);
    return userId;
  },
});

/** Runs on every sign-in, so accounts made before a rule change still get picked up. */
export const onSignIn = internalMutation({
  args: { method: vMethod, userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { profile } = args.method;
    await syncContactAndAdmin(ctx, args.userId, profile.email, profile.emailVerified);
    return null;
  },
});

/** The signed-in builder's public fields, or null when signed out. */
export const me = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      name: v.string(),
      avatarUrl: v.union(v.string(), v.null()),
      githubLogin: v.union(v.string(), v.null()),
      provider: v.union(v.literal("github"), v.literal("google")),
      isAdmin: v.boolean(),
    }),
  ),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const user = await ctx.db.get("users", userId);
    if (user === null) return null;
    return {
      name: user.name,
      avatarUrl: user.avatarUrl ?? null,
      githubLogin: user.githubLogin ?? null,
      provider: user.provider,
      isAdmin: user.isAdmin === true,
    };
  },
});
