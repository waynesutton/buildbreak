import { v } from "convex/values";
import { internal } from "./_generated/api";
import {
  internalMutation,
  mutation,
  query,
  type QueryCtx,
} from "./_generated/server";
import { requireSuperAdmin } from "./superAdmin";
import { STACK_IDS } from "./partnerStack";
import {
  PRIZE_WEEKS,
  prizeSheet,
  prizeWeek,
  type PrizeSheet,
  type PrizeWeek,
} from "./prizeModel";

// Callers from before Week 3 send no week, so they keep meaning Week 2.
const weekArg = v.optional(prizeWeek);

function current(ctx: QueryCtx, week: PrizeWeek) {
  return ctx.db
    .query("prizeReleases")
    .withIndex("by_week", (q) => q.eq("week", week))
    .unique();
}

// Only a committed publication wakes public subscribers. Browser time cannot unlock a draft.
async function publishedSheet(ctx: QueryCtx, week: PrizeWeek) {
  const row = await current(ctx, week);
  return row?.publishedAt && row.publishedAt >= PRIZE_WEEKS[week].releaseAt
    ? row.sheet
    : null;
}

// Week 2 only. Kept so homepage tabs opened before the Week 3 deploy keep working.
export const published = query({
  args: {},
  handler: async (ctx) => publishedSheet(ctx, "week-2"),
});

export const publishedWeeks = query({
  args: {},
  handler: async (ctx) => {
    const sheets: Partial<Record<PrizeWeek, PrizeSheet>> = {};
    for (const week of Object.keys(PRIZE_WEEKS) as PrizeWeek[]) {
      const sheet = await publishedSheet(ctx, week);
      if (sheet) sheets[week] = sheet;
    }
    return sheets;
  },
});

export const review = query({
  args: { week: weekArg },
  handler: async (ctx, { week = "week-2" }) => {
    await requireSuperAdmin(ctx);
    const row = await current(ctx, week);
    return (
      row && {
        sheet: row.sheet,
        revision: row.revision,
        status: row.publishedAt ? "live" : row.job ? "queued" : "draft",
      }
    );
  },
});

const isSvg = (art: string) => art.startsWith("<svg ");

export const stage = mutation({
  args: { sheet: prizeSheet, revision: v.number(), week: weekArg },
  handler: async (ctx, { sheet, revision, week = "week-2" }) => {
    await requireSuperAdmin(ctx);
    const row = await current(ctx, week);
    if (row?.publishedAt || row?.job || (row?.revision ?? 0) !== revision)
      throw new Error("Review the current draft first.");
    const expected = PRIZE_WEEKS[week];
    if (
      sheet.hardware.length !== expected.hardware ||
      sheet.offers.length !== expected.offers
    )
      throw new Error(
        `Expected ${expected.hardware} prizes and ${expected.offers} offers.`,
      );
    for (const group of [sheet.hardware, sheet.offers]) {
      if (new Set(group.map((item) => item.partner)).size !== group.length)
        throw new Error("Duplicate partner within a section.");
      for (const item of group) {
        if (
          !STACK_IDS.includes(item.partner) ||
          Object.values(item).some(
            (value) => typeof value === "string" && !value.trim(),
          )
        )
          throw new Error("Check partner names and empty fields.");
        if (item.href !== undefined && !/^https?:\/\/[^\s]+$/.test(item.href))
          throw new Error("Invalid prize link.");
      }
    }
    for (const { image, back } of sheet.hardware) {
      if (
        (!["watch", "board"].includes(image) && !isSvg(image)) ||
        (back !== undefined && !isSvg(back))
      )
        throw new Error("Invalid prize artwork.");
    }
    const data = { week, sheet, revision: revision + 1 };
    if (row) await ctx.db.patch(row._id, data);
    else await ctx.db.insert("prizeReleases", data);
  },
});

export const queue = mutation({
  args: {
    revision: v.number(),
    cancel: v.boolean(),
    immediate: v.boolean(),
    week: weekArg,
  },
  handler: async (ctx, { revision, cancel, immediate, week = "week-2" }) => {
    await requireSuperAdmin(ctx);
    const row = await current(ctx, week);
    if (!row || row.revision !== revision || row.publishedAt)
      throw new Error("Review the current release first.");
    if ((cancel && !row.job) || (!cancel && row.job)) return;
    if (cancel && row.job) {
      await ctx.scheduler.cancel(row.job);
      await ctx.db.patch(row._id, { job: undefined, revision: revision + 1 });
      return;
    }
    const { label, releaseAt, closesAt } = PRIZE_WEEKS[week];
    const now = Date.now();
    if (now >= closesAt) throw new Error(`${label} has ended.`);
    const due = now >= releaseAt;
    if (immediate !== due)
      throw new Error("Release time changed. Review again.");
    if (due) {
      await ctx.db.patch(row._id, { publishedAt: now });
      return;
    }
    const job = await ctx.scheduler.runAt(releaseAt, internal.prizes.publish, {
      revision,
      week,
    });
    await ctx.db.patch(row._id, { job });
  },
});

// CLI-only fix for offer copy after publish, since stage refuses published sheets.
export const amendOffers = internalMutation({
  args: { offers: prizeSheet.fields.offers, week: weekArg },
  handler: async (ctx, { offers, week = "week-2" }) => {
    const row = await current(ctx, week);
    if (!row?.publishedAt) throw new Error("No published sheet to amend.");
    if (new Set(offers.map((item) => item.partner)).size !== offers.length)
      throw new Error("Duplicate partner within a section.");
    for (const item of offers) {
      if (!STACK_IDS.includes(item.partner) || !/^https?:\/\/[^\s]+$/.test(item.href))
        throw new Error(`Check offer for ${item.partner}.`);
    }
    await ctx.db.patch(row._id, { sheet: { ...row.sheet, offers } });
  },
});

export const publish = internalMutation({
  args: { revision: v.number(), week: weekArg },
  handler: async (ctx, { revision, week = "week-2" }) => {
    const row = await current(ctx, week);
    const { releaseAt, closesAt } = PRIZE_WEEKS[week];
    const now = Date.now();
    if (
      !row?.job ||
      row.revision !== revision ||
      now < releaseAt ||
      row.publishedAt
    )
      return;
    await ctx.db.patch(row._id, {
      job: undefined,
      publishedAt: now < closesAt ? now : undefined,
    });
  },
});
