import { getAuthUserId } from "@convex-dev/auth/server";
import type { Id } from "./_generated/dataModel";
import { env, type MutationCtx, type QueryCtx } from "./_generated/server";

/**
 * Super admins are named in SUPER_ADMIN_EMAILS and matched against the address the
 * sign-in provider verified. Nothing a browser sends can claim it.
 */
export async function superAdminEmail(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">,
): Promise<string | null> {
  const allowed = (env.SUPER_ADMIN_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0);
  if (allowed.length === 0) return null;
  const contact = await ctx.db
    .query("userContacts")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .unique();
  if (contact === null || !contact.emailVerified) return null;
  const email = contact.email.toLowerCase();
  return allowed.includes(email) ? email : null;
}

/** Every email, perk and admin-role function calls this first. Returns the caller's email. */
export async function requireSuperAdmin(ctx: QueryCtx | MutationCtx): Promise<string> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) throw new Error("Sign in first.");
  const email = await superAdminEmail(ctx, userId);
  if (email === null) throw new Error("Super admins only.");
  return email;
}
