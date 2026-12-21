import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { onPerksChanged } from "./email";
import { requireSuperAdmin } from "./superAdmin";

const PERK_LIMIT = 50;

const perkFields = {
  partner: v.string(),
  offer: v.string(),
  howToClaim: v.string(),
  claimUrl: v.union(v.string(), v.null()),
  code: v.union(v.string(), v.null()),
};

function cleanText(value: string, label: string, max: number): string {
  const text = value.trim();
  if (text.length < 1 || text.length > max) {
    throw new ConvexError(`Enter ${label} of 1 to ${max} characters.`);
  }
  return text;
}

function cleanUrl(value: string | null): string | undefined {
  const text = value?.trim() ?? "";
  if (text.length === 0) return undefined;
  let ok = false;
  try {
    ok = new URL(text).protocol === "https:";
  } catch {
    ok = false;
  }
  if (!ok || text.length > 300) throw new ConvexError("Enter a claim link that starts with https://.");
  return text;
}

/** Every perk, with codes, for the super admin editor. */
export const list = query({
  args: {},
  returns: v.array(
    v.object({ id: v.id("perks"), ...perkFields, approved: v.boolean(), updatedAt: v.number() }),
  ),
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    const rows = await ctx.db.query("perks").take(PERK_LIMIT);
    return rows
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((row) => ({
        id: row._id,
        partner: row.partner,
        offer: row.offer,
        howToClaim: row.howToClaim,
        claimUrl: row.claimUrl ?? null,
        code: row.code ?? null,
        approved: row.approved,
        updatedAt: row.updatedAt,
      }));
  },
});

/** Approved perks for a signed-in builder's profile. Signed-out visitors get nothing. */
export const listMine = query({
  args: {},
  returns: v.array(v.object({ id: v.id("perks"), ...perkFields })),
  handler: async (ctx) => {
    if ((await getAuthUserId(ctx)) === null) return [];
    const rows = await ctx.db
      .query("perks")
      .withIndex("by_approved_and_sortOrder", (q) => q.eq("approved", true))
      .take(PERK_LIMIT);
    return rows.map((row) => ({
      id: row._id,
      partner: row.partner,
      offer: row.offer,
      howToClaim: row.howToClaim,
      claimUrl: row.claimUrl ?? null,
      code: row.code ?? null,
    }));
  },
});

/** Adds a perk or edits one. A saved perk always goes back to unapproved. */
export const save = mutation({
  args: { id: v.optional(v.id("perks")), ...perkFields },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    const code = args.code?.trim() ?? "";
    if (code.length > 100) throw new ConvexError("Enter a code of up to 100 characters.");
    const fields = {
      partner: cleanText(args.partner, "a partner name", 60),
      offer: cleanText(args.offer, "an offer", 160),
      howToClaim: cleanText(args.howToClaim, "claim steps", 600),
      claimUrl: cleanUrl(args.claimUrl),
      code: code.length > 0 ? code : undefined,
      // Re-approval is on purpose: what was approved is not what is saved now.
      approved: false,
      updatedAt: Date.now(),
    };
    if (args.id === undefined) {
      const existing = await ctx.db.query("perks").take(PERK_LIMIT);
      if (existing.length >= PERK_LIMIT) throw new ConvexError("Remove a perk before adding another.");
      await ctx.db.insert("perks", { ...fields, sortOrder: Date.now() });
    } else {
      if ((await ctx.db.get("perks", args.id)) === null) {
        throw new ConvexError("That perk no longer exists.");
      }
      await ctx.db.patch("perks", args.id, fields);
    }
    await onPerksChanged(ctx);
    return null;
  },
});

export const setApproved = mutation({
  args: { id: v.id("perks"), approved: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    const perk = await ctx.db.get("perks", args.id);
    if (perk === null) throw new ConvexError("That perk no longer exists.");
    if (perk.approved === args.approved) return null;
    await ctx.db.patch("perks", args.id, { approved: args.approved, updatedAt: Date.now() });
    await onPerksChanged(ctx);
    return null;
  },
});

export const remove = mutation({
  args: { id: v.id("perks") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    if ((await ctx.db.get("perks", args.id)) === null) return null;
    await ctx.db.delete("perks", args.id);
    await onPerksChanged(ctx);
    return null;
  },
});
