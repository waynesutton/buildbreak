import { internalQuery, mutation } from "./_generated/server";
import { v } from "convex/values";
import { queueWelcome } from "./email";

// Normalize user supplied X/Twitter handles whether entered as "handle", "@handle", or a profile URL.
function normalizeHandle(raw: string): string {
  const trimmed = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?(x|twitter)\.com\//i, "")
    .replace(/^@+/, "")
    .split(/[/?#]/)[0]
    .trim();

  if (!trimmed) {
    throw new Error("Enter your X handle.");
  }
  if (!/^[A-Za-z0-9_]{1,15}$/.test(trimmed)) {
    throw new Error("Use a valid X handle (letters, numbers, underscore, up to 15 characters).");
  }
  return `@${trimmed}`;
}

/**
 * Store or update a builder signup for Build Break notifications.
 */
export const submitSignup = mutation({
  args: {
    name: v.string(),
    email: v.string(),
    twitterHandle: v.string(),
    notifyUpdates: v.boolean(),
    partnerOptIn: v.boolean(),
  },
  returns: v.object({
    status: v.union(v.literal("created"), v.literal("updated")),
    id: v.id("signups"),
    twitterHandle: v.string(),
  }),
  handler: async (ctx, args) => {
    const name = args.name.trim();
    if (name.length < 1 || name.length > 120) {
      throw new Error("Enter your name.");
    }

    const email = args.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      throw new Error("Enter a valid email address.");
    }

    const twitterHandle = normalizeHandle(args.twitterHandle);
    const now = Date.now();

    // Upsert by email so returning visitors update their preferences without duplicate rows.
    const existing = await ctx.db
      .query("signups")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        name,
        twitterHandle,
        notifyUpdates: args.notifyUpdates,
        partnerOptIn: args.partnerOptIn,
        updatedAt: now,
      });
      return {
        status: "updated" as const,
        id: existing._id,
        twitterHandle,
      };
    }

    const id = await ctx.db.insert("signups", {
      name,
      email,
      twitterHandle,
      notifyUpdates: args.notifyUpdates,
      partnerOptIn: args.partnerOptIn,
      createdAt: now,
      updatedAt: now,
    });

    // Someone who already has an account isn't new, so they skip the welcome email.
    const account = await ctx.db
      .query("userContacts")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();
    if (account === null && args.notifyUpdates) {
      await queueWelcome(ctx, { email, name, source: "signup" });
    }

    return {
      status: "created" as const,
      id,
      twitterHandle,
    };
  },
});

/**
 * Total signups, for the Convex dashboard and CLI. Internal so visitors can't read it.
 */
export const getSignupCount = internalQuery({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const rows = await ctx.db.query("signups").collect();
    return rows.length;
  },
});
