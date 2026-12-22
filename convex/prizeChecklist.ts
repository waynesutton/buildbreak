import { v } from "convex/values";
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { requireAdmin } from "./admin";
import { superAdminEmail, requireSuperAdmin } from "./superAdmin";

// Prizes each week's winner is owed, one line per thing a partner sends (Admin > Winners).
// The lists live only in the database: this repo is public and later weeks aren't announced.

const SLOTS = ["week-1", "week-2", "week-3", "week-4", "week-5", "grand"];

async function listFor(ctx: QueryCtx | MutationCtx, slotKey: string) {
  return await ctx.db
    .query("prizeChecklists")
    .withIndex("by_slotKey", (q) => q.eq("slotKey", slotKey))
    .unique();
}

async function winnerFor(ctx: QueryCtx | MutationCtx, slotKey: string) {
  if (slotKey === "grand") {
    return await ctx.db
      .query("submissions")
      .withIndex("by_grandWinner", (q) => q.eq("grandWinner", true))
      .first();
  }
  const weekly = await ctx.db
    .query("submissions")
    .withIndex("by_weeklyWinner", (q) => q.eq("weeklyWinner", true))
    .take(20);
  return weekly.find((row) => row.weekId === slotKey) ?? null;
}

/** Every week's list, with what the picked winner has been sent. */
export const list = query({
  args: {},
  returns: v.array(
    v.object({
      slotKey: v.string(),
      submissionId: v.union(v.id("submissions"), v.null()),
      items: v.array(
        v.object({
          id: v.string(),
          partner: v.string(),
          prize: v.string(),
          sentAt: v.union(v.number(), v.null()),
        }),
      ),
    }),
  ),
  handler: async (ctx) => {
    const userId = await requireAdmin(ctx);
    const isSuper = (await superAdminEmail(ctx, userId)) !== null;
    const slots = await Promise.all(
      SLOTS.map(async (slotKey) => {
        const [checklist, winner] = await Promise.all([listFor(ctx, slotKey), winnerFor(ctx, slotKey)]);
        const fulfillment = winner
          ? await ctx.db
              .query("winnerFulfillment")
              .withIndex("by_submissionId", (q) => q.eq("submissionId", winner._id))
              .unique()
          : null;
        const sent = new Map((fulfillment?.sentPrizes ?? []).map((entry) => [entry.id, entry.at]));
        return {
          slotKey,
          submissionId: winner?._id ?? null,
          items: (checklist?.items ?? []).map((item) => ({ ...item, sentAt: sent.get(item.id) ?? null })),
        };
      }),
    );
    // Judges don't see prizes for weeks that have no winner, because those may be unannounced.
    return isSuper ? slots : slots.filter((slot) => slot.submissionId !== null);
  },
});

/** Checks one prize off, or back on, for the winner of a week. */
export const setSent = mutation({
  args: {
    slotKey: v.string(),
    submissionId: v.id("submissions"),
    itemId: v.string(),
    sent: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, { slotKey, submissionId, itemId, sent }) => {
    await requireAdmin(ctx);
    const [checklist, winner] = await Promise.all([listFor(ctx, slotKey), winnerFor(ctx, slotKey)]);
    if (winner?._id !== submissionId) throw new Error("The winner changed. Check the page and try again.");
    if (!checklist?.items.some((item) => item.id === itemId)) {
      throw new Error("That prize is no longer on the list.");
    }
    const row = await ctx.db
      .query("winnerFulfillment")
      .withIndex("by_submissionId", (q) => q.eq("submissionId", submissionId))
      .unique();
    const before = row?.sentPrizes ?? [];
    if (sent === before.some((entry) => entry.id === itemId)) return null;
    const now = Date.now();
    const sentPrizes = sent
      ? [...before, { id: itemId, at: now }]
      : before.filter((entry) => entry.id !== itemId);
    if (row) await ctx.db.patch("winnerFulfillment", row._id, { sentPrizes, updatedAt: now });
    else await ctx.db.insert("winnerFulfillment", { submissionId, sentPrizes, updatedAt: now });
    return null;
  },
});

async function saveLines(ctx: MutationCtx, slotKey: string, text: string) {
  if (!SLOTS.includes(slotKey)) throw new Error("Unknown week.");
  const lines = text.split("\n").map((line) => line.trim().replace(/^[-*]\s+/, "")).filter(Boolean);
  if (lines.length > 60) throw new Error("Keep the list to 60 lines.");
  const parsed = lines.map((line) => {
    const match = /^([^:]{1,40}):\s*(\S.{0,299})$/.exec(line);
    if (!match) throw new Error(`Write this line as "Partner: prize": ${line.slice(0, 60)}`);
    return { partner: match[1].trim(), prize: match[2].trim() };
  });

  // Lines keep their id, and so their checkmark, when reordered or reworded.
  const existing = await listFor(ctx, slotKey);
  const unused = [...(existing?.items ?? [])];
  const take = (test: (item: (typeof unused)[number]) => boolean) => {
    const index = unused.findIndex(test);
    return index < 0 ? undefined : unused.splice(index, 1)[0].id;
  };
  const exact = parsed.map((line) => take((item) => item.partner === line.partner && item.prize === line.prize));
  const now = Date.now();
  const items = parsed.map((line, index) => ({
    id: exact[index] ?? take((item) => item.partner === line.partner) ?? `${slotKey}-${now}-${index}`,
    ...line,
  }));
  if (existing) await ctx.db.patch("prizeChecklists", existing._id, { items });
  else await ctx.db.insert("prizeChecklists", { slotKey, items });
}

export const saveList = mutation({
  args: { slotKey: v.string(), text: v.string() },
  returns: v.null(),
  handler: async (ctx, { slotKey, text }) => {
    await requireSuperAdmin(ctx);
    await saveLines(ctx, slotKey, text);
    return null;
  },
});

/**
 * Fills lists from the planning doc, run from the CLI. Existing lists are left alone unless
 * replace is set, which keeps checkmarks the same way an edit on the page does.
 */
export const importLists = internalMutation({
  args: {
    lists: v.array(v.object({ slotKey: v.string(), text: v.string() })),
    replace: v.optional(v.boolean()),
  },
  returns: v.array(v.string()),
  handler: async (ctx, { lists, replace }) => {
    const added: Array<string> = [];
    for (const { slotKey, text } of lists) {
      if (!replace && (await listFor(ctx, slotKey))) continue;
      await saveLines(ctx, slotKey, text);
      added.push(slotKey);
    }
    return added;
  },
});
