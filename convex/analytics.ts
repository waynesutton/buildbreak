import { internalMutation, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { requireAdmin } from "./admin";

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const SESSION_TTL_MS = 90_000;
const MAX_RECORD_KEYS = 80;
const ROLLUP_BATCH_LIMIT = 400;
const RAW_RETENTION_MS = 30 * DAY_MS;
const RAW_PRUNE_BATCH_LIMIT = 500;

export const rangeValidator = v.union(
  v.literal("today"),
  v.literal("yesterday"),
  v.literal("24h"),
  v.literal("7d"),
  v.literal("30d"),
  v.literal("90d"),
  v.literal("6m"),
  v.literal("12m"),
  v.literal("all"),
);

export type StatsRange =
  | "today"
  | "yesterday"
  | "24h"
  | "7d"
  | "30d"
  | "90d"
  | "6m"
  | "12m"
  | "all";

// Convex record keys must be ASCII, non-empty, and never start with "$" or "_".
function sanitizeKey(raw: string, fallback: string): string {
  const cleaned = raw
    .trim()
    .slice(0, 96)
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/^[$_]+/, "");
  return cleaned.length > 0 ? cleaned : fallback;
}

function normalizePath(raw: string): string {
  const trimmed = raw.trim().split(/[?#]/)[0] || "/";
  const withSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const noTrailing = withSlash.length > 1 ? withSlash.replace(/\/+$/, "") : "/";
  return sanitizeKey(noTrailing, "/");
}

function normalizeReferrer(raw?: string): { referrer: string; aiSource?: string } {
  if (!raw || !raw.trim()) {
    return { referrer: "Direct / none" };
  }
  const input = raw.trim();
  let host = input;
  try {
    const parsed = new URL(input.includes("://") ? input : `https://${input}`);
    host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    host = input.toLowerCase().replace(/^www\./, "").split("/")[0] || "Direct / none";
  }

  if (!host || host === "buildbreak.sh" || host === "localhost" || host === "127.0.0.1") {
    return { referrer: "Direct / none" };
  }

  if (host === "t.co" || host === "x.com" || host === "twitter.com") {
    return { referrer: "X (x.com)" };
  }
  if (host.includes("news.ycombinator.com")) {
    return { referrer: "Hacker News" };
  }
  if (host === "github.com" || host.endsWith(".github.com")) {
    return { referrer: "GitHub" };
  }
  if (host === "convex.dev" || host.endsWith(".convex.dev")) {
    return { referrer: "convex.dev" };
  }
  if (host === "google.com" || host.startsWith("google.")) {
    return { referrer: "Google" };
  }
  if (host.includes("chatgpt.com") || host.includes("chat.openai.com") || host.includes("openai.com")) {
    return { referrer: "ChatGPT", aiSource: "ChatGPT" };
  }
  if (host.includes("claude.ai") || host.includes("anthropic.com")) {
    return { referrer: "Claude", aiSource: "Claude" };
  }
  if (host.includes("perplexity.ai")) {
    return { referrer: "Perplexity", aiSource: "Perplexity" };
  }
  if (host.includes("gemini.google.com") || host.includes("bard.google.com")) {
    return { referrer: "Gemini", aiSource: "Gemini" };
  }

  return { referrer: sanitizeKey(host, "Direct / none") };
}

function normalizeCountry(raw?: string): string {
  const code = (raw || "").trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(code)) {
    return code;
  }
  return "UN";
}

function roundCoord(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return 0;
  const clamped = Math.max(min, Math.min(max, val));
  // Coarse 0.5 degree rounding prevents pinpointing individual users.
  return Math.round(clamped * 2) / 2;
}

function incrementMap(map: Record<string, number>, key: string, delta: number): void {
  const safeKey = sanitizeKey(key, "other");
  if (safeKey in map) {
    map[safeKey] += delta;
    return;
  }
  if (Object.keys(map).length < MAX_RECORD_KEYS) {
    map[safeKey] = delta;
  } else {
    map["other"] = (map["other"] || 0) + delta;
  }
}

function mergeMaps(target: Record<string, number>, source: Record<string, number>): void {
  for (const [k, vCount] of Object.entries(source)) {
    if (vCount > 0) {
      target[k] = (target[k] || 0) + vCount;
    }
  }
}

function sortBreakdown(
  map: Record<string, number>,
  limit: number,
): Array<{ key: string; count: number; share: number }> {
  const entries = Object.entries(map).filter(([, c]) => c > 0);
  entries.sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [, c]) => sum + c, 0);
  return entries.slice(0, limit).map(([key, count]) => ({
    key,
    count,
    share: total > 0 ? Math.round((count / total) * 100) : 0,
  }));
}

/**
 * Conflict-free page view tracker.
 * Inserts one immutable pageViews row and upserts only this tab's own activeSessions row.
 */
export const trackPageView = mutation({
  args: {
    sessionKey: v.string(),
    path: v.string(),
    referrer: v.optional(v.string()),
    country: v.optional(v.string()),
    city: v.optional(v.string()),
    lat: v.number(),
    lon: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const now = Date.now();
    const sessionKey = sanitizeKey(args.sessionKey, `s-${now}`).slice(0, 64);
    const path = normalizePath(args.path);
    const { referrer, aiSource } = normalizeReferrer(args.referrer);
    const country = normalizeCountry(args.country);
    const city = sanitizeKey(args.city || "Earth", "Earth").slice(0, 48);
    const lat = roundCoord(args.lat, -85, 85);
    const lon = roundCoord(args.lon, -180, 180);

    // Check only this tab's single presence row so concurrent visitors never collide.
    const existing = await ctx.db
      .query("activeSessions")
      .withIndex("by_sessionKey", (q) => q.eq("sessionKey", sessionKey))
      .unique();

    const isNewSession = !existing;

    if (existing) {
      await ctx.db.patch("activeSessions", existing._id, {
        path,
        country,
        city,
        lat,
        lon,
        pageCount: existing.pageCount + 1,
        lastSeenAt: now,
      });
    } else {
      await ctx.db.insert("activeSessions", {
        sessionKey,
        path,
        country,
        city,
        lat,
        lon,
        pageCount: 1,
        startedAt: now,
        lastSeenAt: now,
      });
    }

    // Pure append-only insert: zero read-set overlap with other visitors.
    await ctx.db.insert("pageViews", {
      path,
      referrer,
      ...(aiSource ? { aiSource } : {}),
      country,
      city,
      lat,
      lon,
      sessionKey,
      isNewSession,
      createdAt: now,
    });

    return null;
  },
});

/**
 * Conflict-free presence heartbeat updating only the caller's own activeSessions document.
 */
export const heartbeat = mutation({
  args: {
    sessionKey: v.string(),
    path: v.string(),
    country: v.optional(v.string()),
    city: v.optional(v.string()),
    lat: v.number(),
    lon: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const now = Date.now();
    const sessionKey = sanitizeKey(args.sessionKey, "").slice(0, 64);
    if (!sessionKey) return null;

    const path = normalizePath(args.path);
    const existing = await ctx.db
      .query("activeSessions")
      .withIndex("by_sessionKey", (q) => q.eq("sessionKey", sessionKey))
      .unique();

    if (existing) {
      await ctx.db.patch("activeSessions", existing._id, {
        path,
        lastSeenAt: now,
      });
    } else {
      await ctx.db.insert("activeSessions", {
        sessionKey,
        path,
        country: normalizeCountry(args.country),
        city: sanitizeKey(args.city || "Earth", "Earth").slice(0, 48),
        lat: roundCoord(args.lat, -85, 85),
        lon: roundCoord(args.lon, -180, 180),
        pageCount: 1,
        startedAt: now,
        lastSeenAt: now,
      });
    }

    return null;
  },
});

/**
 * Single-writer cron job that removes expired live sessions and records their duration/bounce summary.
 */
export const pruneActiveSessions = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const cutoff = Date.now() - SESSION_TTL_MS;
    const stale = await ctx.db
      .query("activeSessions")
      .withIndex("by_lastSeenAt", (q) => q.lt("lastSeenAt", cutoff))
      .take(200);

    for (const session of stale) {
      const durationMs = Math.max(5_000, session.lastSeenAt - session.startedAt);
      await ctx.db.insert("sessionSummaries", {
        durationMs,
        bounced: session.pageCount <= 1,
        endedAt: session.lastSeenAt,
      });
      await ctx.db.delete("activeSessions", session._id);
    }

    return stale.length;
  },
});

/**
 * Single-writer cron job rolling new append-only pageViews and sessionSummaries into hourly and daily buckets.
 * One serialized writer eliminates all OCC contention on aggregate counters.
 */
export const rollupAnalytics = internalMutation({
  args: {},
  returns: v.object({
    processedViews: v.number(),
    processedSessions: v.number(),
  }),
  handler: async (ctx) => {
    let cursor = await ctx.db
      .query("rollupCursor")
      .withIndex("by_key", (q) => q.eq("key", "main"))
      .unique();

    if (!cursor) {
      const id = await ctx.db.insert("rollupCursor", {
        key: "main",
        lastPageViewCreatedAt: 0,
        lastSessionEndedAt: 0,
      });
      cursor = (await ctx.db.get("rollupCursor", id))!;
    }

    const newViews = await ctx.db
      .query("pageViews")
      .withIndex("by_createdAt", (q) => q.gt("createdAt", cursor.lastPageViewCreatedAt))
      .order("asc")
      .take(ROLLUP_BATCH_LIMIT);

    const newSessions = await ctx.db
      .query("sessionSummaries")
      .withIndex("by_endedAt", (q) => q.gt("endedAt", cursor.lastSessionEndedAt))
      .order("asc")
      .take(ROLLUP_BATCH_LIMIT);

    if (newViews.length === 0 && newSessions.length === 0) {
      return { processedViews: 0, processedSessions: 0 };
    }

    type BucketDelta = {
      pageviews: number;
      visitors: number;
      bouncedSessions: number;
      completedSessions: number;
      totalDurationMs: number;
      pages: Record<string, number>;
      referrers: Record<string, number>;
      aiSources: Record<string, number>;
      countries: Record<string, number>;
    };

    const makeDelta = (): BucketDelta => ({
      pageviews: 0,
      visitors: 0,
      bouncedSessions: 0,
      completedSessions: 0,
      totalDurationMs: 0,
      pages: {},
      referrers: {},
      aiSources: {},
      countries: {},
    });

    const hourDeltas = new Map<number, BucketDelta>();
    const dayDeltas = new Map<number, BucketDelta>();

    const getBucket = (map: Map<number, BucketDelta>, key: number): BucketDelta => {
      let existing = map.get(key);
      if (!existing) {
        existing = makeDelta();
        map.set(key, existing);
      }
      return existing;
    };

    for (const view of newViews) {
      const hourStart = Math.floor(view.createdAt / HOUR_MS) * HOUR_MS;
      const dayStart = Math.floor(view.createdAt / DAY_MS) * DAY_MS;

      for (const bucket of [getBucket(hourDeltas, hourStart), getBucket(dayDeltas, dayStart)]) {
        bucket.pageviews += 1;
        if (view.isNewSession) {
          bucket.visitors += 1;
        }
        incrementMap(bucket.pages, view.path, 1);
        incrementMap(bucket.referrers, view.referrer, 1);
        if (view.aiSource) {
          incrementMap(bucket.aiSources, view.aiSource, 1);
        }
        incrementMap(bucket.countries, view.country, 1);
      }
    }

    for (const sess of newSessions) {
      const hourStart = Math.floor(sess.endedAt / HOUR_MS) * HOUR_MS;
      const dayStart = Math.floor(sess.endedAt / DAY_MS) * DAY_MS;

      for (const bucket of [getBucket(hourDeltas, hourStart), getBucket(dayDeltas, dayStart)]) {
        bucket.completedSessions += 1;
        if (sess.bounced) {
          bucket.bouncedSessions += 1;
        }
        bucket.totalDurationMs += sess.durationMs;
      }
    }

    for (const [hourStart, delta] of hourDeltas.entries()) {
      const existing = await ctx.db
        .query("hourlyStats")
        .withIndex("by_hourStart", (q) => q.eq("hourStart", hourStart))
        .unique();

      if (existing) {
        const pages = { ...existing.pages };
        const referrers = { ...existing.referrers };
        const aiSources = { ...existing.aiSources };
        const countries = { ...existing.countries };
        mergeMaps(pages, delta.pages);
        mergeMaps(referrers, delta.referrers);
        mergeMaps(aiSources, delta.aiSources);
        mergeMaps(countries, delta.countries);

        await ctx.db.patch("hourlyStats", existing._id, {
          pageviews: existing.pageviews + delta.pageviews,
          visitors: existing.visitors + delta.visitors,
          bouncedSessions: existing.bouncedSessions + delta.bouncedSessions,
          completedSessions: existing.completedSessions + delta.completedSessions,
          totalDurationMs: existing.totalDurationMs + delta.totalDurationMs,
          pages,
          referrers,
          aiSources,
          countries,
        });
      } else {
        await ctx.db.insert("hourlyStats", {
          hourStart,
          ...delta,
        });
      }
    }

    for (const [dayStart, delta] of dayDeltas.entries()) {
      const existing = await ctx.db
        .query("dailyStats")
        .withIndex("by_dayStart", (q) => q.eq("dayStart", dayStart))
        .unique();

      if (existing) {
        const pages = { ...existing.pages };
        const referrers = { ...existing.referrers };
        const aiSources = { ...existing.aiSources };
        const countries = { ...existing.countries };
        mergeMaps(pages, delta.pages);
        mergeMaps(referrers, delta.referrers);
        mergeMaps(aiSources, delta.aiSources);
        mergeMaps(countries, delta.countries);

        await ctx.db.patch("dailyStats", existing._id, {
          pageviews: existing.pageviews + delta.pageviews,
          visitors: existing.visitors + delta.visitors,
          bouncedSessions: existing.bouncedSessions + delta.bouncedSessions,
          completedSessions: existing.completedSessions + delta.completedSessions,
          totalDurationMs: existing.totalDurationMs + delta.totalDurationMs,
          pages,
          referrers,
          aiSources,
          countries,
        });
      } else {
        await ctx.db.insert("dailyStats", {
          dayStart,
          ...delta,
        });
      }
    }

    const nextViewTs =
      newViews.length > 0 ? newViews[newViews.length - 1].createdAt : cursor.lastPageViewCreatedAt;
    const nextSessTs =
      newSessions.length > 0 ? newSessions[newSessions.length - 1].endedAt : cursor.lastSessionEndedAt;

    await ctx.db.patch("rollupCursor", cursor._id, {
      lastPageViewCreatedAt: nextViewTs,
      lastSessionEndedAt: nextSessTs,
    });

    return {
      processedViews: newViews.length,
      processedSessions: newSessions.length,
    };
  },
});

/**
 * Daily cleanup of raw pageViews and sessionSummaries older than 30 days.
 * hourlyStats and dailyStats are never deleted, so admin totals keep their full history.
 */
export const pruneRawAnalytics = internalMutation({
  args: {},
  returns: v.object({
    deletedViews: v.number(),
    deletedSessions: v.number(),
  }),
  handler: async (ctx) => {
    const cursor = await ctx.db
      .query("rollupCursor")
      .withIndex("by_key", (q) => q.eq("key", "main"))
      .unique();
    // Without a cursor nothing has been counted yet, so nothing is safe to delete.
    if (!cursor) return { deletedViews: 0, deletedSessions: 0 };

    // Stop at the rollup cursor so a stalled rollup can never lose uncounted rows.
    const cutoff = Date.now() - RAW_RETENTION_MS;
    const viewCutoff = Math.min(cutoff, cursor.lastPageViewCreatedAt);
    const sessionCutoff = Math.min(cutoff, cursor.lastSessionEndedAt);

    const oldViews = await ctx.db
      .query("pageViews")
      .withIndex("by_createdAt", (q) => q.lt("createdAt", viewCutoff))
      .take(RAW_PRUNE_BATCH_LIMIT);
    const oldSessions = await ctx.db
      .query("sessionSummaries")
      .withIndex("by_endedAt", (q) => q.lt("endedAt", sessionCutoff))
      .take(RAW_PRUNE_BATCH_LIMIT);

    for (const view of oldViews) {
      await ctx.db.delete("pageViews", view._id);
    }
    for (const session of oldSessions) {
      await ctx.db.delete("sessionSummaries", session._id);
    }

    // A full batch means more may be waiting. Continue in a new transaction to stay within limits.
    if (oldViews.length === RAW_PRUNE_BATCH_LIMIT || oldSessions.length === RAW_PRUNE_BATCH_LIMIT) {
      await ctx.scheduler.runAfter(0, internal.analytics.pruneRawAnalytics, {});
    }

    return { deletedViews: oldViews.length, deletedSessions: oldSessions.length };
  },
});

function resolveWindow(
  range: StatsRange,
  anchorHourMs: number,
): { startMs: number; endMs: number; useHourly: boolean } {
  const todayStart = Math.floor(anchorHourMs / DAY_MS) * DAY_MS;
  const endMs = anchorHourMs + HOUR_MS;

  switch (range) {
    case "today":
      return { startMs: todayStart, endMs, useHourly: true };
    case "yesterday":
      return { startMs: todayStart - DAY_MS, endMs: todayStart, useHourly: true };
    case "24h":
      return { startMs: endMs - 24 * HOUR_MS, endMs, useHourly: true };
    case "7d":
      return { startMs: endMs - 7 * DAY_MS, endMs, useHourly: true };
    case "30d":
      return { startMs: todayStart - 29 * DAY_MS, endMs, useHourly: false };
    case "90d":
      return { startMs: todayStart - 89 * DAY_MS, endMs, useHourly: false };
    case "6m":
      return { startMs: todayStart - 180 * DAY_MS, endMs, useHourly: false };
    case "12m":
      return { startMs: todayStart - 365 * DAY_MS, endMs, useHourly: false };
    case "all":
      return { startMs: 0, endMs, useHourly: false };
  }
}

const breakdownItemValidator = v.object({
  key: v.string(),
  count: v.number(),
  share: v.number(),
});

/**
 * Admins only: read-only site stats for /admin?view=stats.
 * Reads bounded pre-aggregated buckets plus the small unrolled tail for instant live updates.
 * Never reads Date.now() directly so subscriptions stay reactive and cacheable.
 */
export const getStats = query({
  args: {
    range: rangeValidator,
    anchorHourMs: v.number(),
  },
  returns: v.object({
    liveCount: v.number(),
    visitors: v.number(),
    pageviews: v.number(),
    bounceRate: v.number(),
    avgVisitSeconds: v.number(),
    aiSharePercent: v.number(),
    timeline: v.array(
      v.object({
        ts: v.number(),
        pageviews: v.number(),
        visitors: v.number(),
      }),
    ),
    topPages: v.array(breakdownItemValidator),
    referrers: v.array(breakdownItemValidator),
    aiReferrals: v.array(breakdownItemValidator),
    countries: v.array(breakdownItemValidator),
    liveNodes: v.array(
      v.object({
        id: v.string(),
        city: v.string(),
        country: v.string(),
        lat: v.number(),
        lon: v.number(),
        path: v.string(),
        lastSeenAt: v.number(),
      }),
    ),
  }),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const { startMs, endMs, useHourly } = resolveWindow(args.range, args.anchorHourMs);

    const active = await ctx.db
      .query("activeSessions")
      .withIndex("by_lastSeenAt")
      .order("desc")
      .take(100);

    const cursor = await ctx.db
      .query("rollupCursor")
      .withIndex("by_key", (q) => q.eq("key", "main"))
      .unique();
    const lastRolledViewTs = cursor?.lastPageViewCreatedAt ?? 0;

    let pageviews = 0;
    let visitors = 0;
    let bouncedSessions = 0;
    let completedSessions = 0;
    let totalDurationMs = 0;

    const pages: Record<string, number> = {};
    const referrers: Record<string, number> = {};
    const aiSources: Record<string, number> = {};
    const countries: Record<string, number> = {};
    const seriesMap = new Map<number, { pageviews: number; visitors: number }>();

    if (useHourly) {
      const buckets = await ctx.db
        .query("hourlyStats")
        .withIndex("by_hourStart", (q) => q.gte("hourStart", startMs).lt("hourStart", endMs))
        .order("asc")
        .take(200);

      for (const b of buckets) {
        pageviews += b.pageviews;
        visitors += b.visitors;
        bouncedSessions += b.bouncedSessions;
        completedSessions += b.completedSessions;
        totalDurationMs += b.totalDurationMs;
        mergeMaps(pages, b.pages);
        mergeMaps(referrers, b.referrers);
        mergeMaps(aiSources, b.aiSources);
        mergeMaps(countries, b.countries);
        seriesMap.set(b.hourStart, { pageviews: b.pageviews, visitors: b.visitors });
      }
    } else {
      const buckets = await ctx.db
        .query("dailyStats")
        .withIndex("by_dayStart", (q) => q.gte("dayStart", startMs).lt("dayStart", endMs))
        .order("asc")
        .take(400);

      for (const b of buckets) {
        pageviews += b.pageviews;
        visitors += b.visitors;
        bouncedSessions += b.bouncedSessions;
        completedSessions += b.completedSessions;
        totalDurationMs += b.totalDurationMs;
        mergeMaps(pages, b.pages);
        mergeMaps(referrers, b.referrers);
        mergeMaps(aiSources, b.aiSources);
        mergeMaps(countries, b.countries);
        seriesMap.set(b.dayStart, { pageviews: b.pageviews, visitors: b.visitors });
      }
    }

    // Merge the bounded tail of recent pageViews not yet rolled up so the stats update immediately.
    if (args.range !== "yesterday") {
      const tailLower = Math.max(startMs, lastRolledViewTs);
      const unrolled = await ctx.db
        .query("pageViews")
        .withIndex("by_createdAt", (q) => q.gt("createdAt", tailLower).lt("createdAt", endMs))
        .order("asc")
        .take(500);

      const unitMs = useHourly ? HOUR_MS : DAY_MS;
      for (const view of unrolled) {
        pageviews += 1;
        if (view.isNewSession) {
          visitors += 1;
        }
        pages[view.path] = (pages[view.path] || 0) + 1;
        referrers[view.referrer] = (referrers[view.referrer] || 0) + 1;
        if (view.aiSource) {
          aiSources[view.aiSource] = (aiSources[view.aiSource] || 0) + 1;
        }
        countries[view.country] = (countries[view.country] || 0) + 1;

        const slot = Math.floor(view.createdAt / unitMs) * unitMs;
        const curr = seriesMap.get(slot) || { pageviews: 0, visitors: 0 };
        curr.pageviews += 1;
        if (view.isNewSession) curr.visitors += 1;
        seriesMap.set(slot, curr);
      }
    }

    // Include active sessions in duration and bounce calculation when no completed summaries exist yet.
    if (completedSessions === 0 && active.length > 0 && args.range !== "yesterday") {
      for (const s of active) {
        completedSessions += 1;
        if (s.pageCount <= 1) bouncedSessions += 1;
        totalDurationMs += Math.max(12_000, s.lastSeenAt - s.startedAt);
      }
    }

    // Normalize timeline into up to 14 clean chronological bars for the Stepped Pulse chart.
    const rawTimeline = Array.from(seriesMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([ts, counts]) => ({ ts, ...counts }));

    const targetSlots = 14;
    let timeline = rawTimeline;
    if (rawTimeline.length > targetSlots) {
      const chunkSize = Math.ceil(rawTimeline.length / targetSlots);
      const compacted: Array<{ ts: number; pageviews: number; visitors: number }> = [];
      for (let i = 0; i < rawTimeline.length; i += chunkSize) {
        const slice = rawTimeline.slice(i, i + chunkSize);
        compacted.push({
          ts: slice[0].ts,
          pageviews: slice.reduce((acc, item) => acc + item.pageviews, 0),
          visitors: slice.reduce((acc, item) => acc + item.visitors, 0),
        });
      }
      timeline = compacted;
    }

    const totalAi = Object.values(aiSources).reduce((acc, n) => acc + n, 0);
    const bounceRate =
      completedSessions > 0 ? Math.round((bouncedSessions / completedSessions) * 100) : 0;
    const avgVisitSeconds =
      completedSessions > 0 ? Math.round(totalDurationMs / completedSessions / 1000) : 0;

    return {
      liveCount: active.length,
      visitors,
      pageviews,
      bounceRate,
      avgVisitSeconds,
      aiSharePercent: pageviews > 0 ? Math.round((totalAi / pageviews) * 100) : 0,
      timeline,
      topPages: sortBreakdown(pages, 6),
      referrers: sortBreakdown(referrers, 6),
      aiReferrals: sortBreakdown(aiSources, 5),
      countries: sortBreakdown(countries, 6),
      liveNodes: active.slice(0, 40).map((s) => ({
        id: s._id,
        city: s.city,
        country: s.country,
        lat: s.lat,
        lon: s.lon,
        path: s.path,
        lastSeenAt: s.lastSeenAt,
      })),
    };
  },
});
