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
import { prizeSheet, releaseAt, closesAt } from "./prizeModel";

const week = "week-2";
function current(ctx: QueryCtx) {
  return ctx.db
    .query("prizeReleases")
    .withIndex("by_week", (q) => q.eq("week", week))
    .unique();
}

// Only a committed publication wakes public subscribers. Browser time cannot unlock a draft.
export const published = query({
  args: {},
  handler: async (ctx) => {
    const row = await current(ctx);
    return row?.publishedAt && row.publishedAt >= releaseAt ? row.sheet : null;
  },
});

export const review = query({
  args: {},
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    const row = await current(ctx);
    return (
      row && {
        sheet: row.sheet,
        revision: row.revision,
        status: row.publishedAt ? "live" : row.job ? "queued" : "draft",
      }
    );
  },
});

export const stage = mutation({
  args: { sheet: prizeSheet, revision: v.number() },
  handler: async (ctx, { sheet, revision }) => {
    await requireSuperAdmin(ctx);
    const row = await current(ctx);
    if (row?.publishedAt || row?.job || (row?.revision ?? 0) !== revision)
      throw new Error("Review the current draft first.");
    if (sheet.hardware.length !== 5 || sheet.offers.length !== 12)
      throw new Error("Expected five prizes and twelve offers.");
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
    for (const { image } of sheet.hardware) {
      if (!["watch", "board"].includes(image) && !image.startsWith("<svg "))
        throw new Error("Invalid prize artwork.");
    }
    const data = { week, sheet, revision: revision + 1 };
    if (row) await ctx.db.patch(row._id, data);
    else await ctx.db.insert("prizeReleases", data);
  },
});

export const queue = mutation({
  args: { revision: v.number(), cancel: v.boolean(), immediate: v.boolean() },
  handler: async (ctx, { revision, cancel, immediate }) => {
    await requireSuperAdmin(ctx);
    const row = await current(ctx);
    if (!row || row.revision !== revision || row.publishedAt)
      throw new Error("Review the current release first.");
    if ((cancel && !row.job) || (!cancel && row.job)) return;
    if (cancel && row.job) {
      await ctx.scheduler.cancel(row.job);
      await ctx.db.patch(row._id, { job: undefined, revision: revision + 1 });
      return;
    }
    const now = Date.now();
    if (now >= closesAt) throw new Error("Week 2 has ended.");
    const due = now >= releaseAt;
    if (immediate !== due)
      throw new Error("Release time changed. Review again.");
    if (due) {
      await ctx.db.patch(row._id, { publishedAt: now });
      return;
    }
    const job = await ctx.scheduler.runAt(releaseAt, internal.prizes.publish, {
      revision,
    });
    await ctx.db.patch(row._id, { job });
  },
});

// CLI-only fix for offer copy after publish, since stage refuses published sheets.
export const amendOffers = internalMutation({
  args: { offers: prizeSheet.fields.offers },
  handler: async (ctx, { offers }) => {
    const row = await current(ctx);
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
  args: { revision: v.number() },
  handler: async (ctx, { revision }) => {
    const row = await current(ctx);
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
