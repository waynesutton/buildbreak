import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // Builder signups for Build Break launch alerts and optional partner updates.
  signups: defineTable({
    name: v.string(),
    email: v.string(),
    twitterHandle: v.string(),
    notifyUpdates: v.boolean(),
    partnerOptIn: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_email", ["email"]),

  // Append-only page view log: pure inserts avoid OCC write conflicts and stream cleanly to S3 Iceberg export.
  pageViews: defineTable({
    path: v.string(),
    referrer: v.string(),
    aiSource: v.optional(v.string()),
    country: v.string(),
    city: v.string(),
    lat: v.number(),
    lon: v.number(),
    sessionKey: v.string(),
    isNewSession: v.boolean(),
    createdAt: v.number(),
  }).index("by_createdAt", ["createdAt"]),

  // Ephemeral per-tab presence: each browser tab only writes its own sessionKey row (zero contention).
  activeSessions: defineTable({
    sessionKey: v.string(),
    path: v.string(),
    country: v.string(),
    city: v.string(),
    lat: v.number(),
    lon: v.number(),
    pageCount: v.number(),
    startedAt: v.number(),
    lastSeenAt: v.number(),
  })
    .index("by_sessionKey", ["sessionKey"])
    .index("by_lastSeenAt", ["lastSeenAt"]),

  // Append-only completed visits materialized by the pruning cron for bounce rate and average visit duration.
  sessionSummaries: defineTable({
    durationMs: v.number(),
    bounced: v.boolean(),
    endedAt: v.number(),
  }).index("by_endedAt", ["endedAt"]),

  // Pre-aggregated hourly stats written exclusively by the single-writer rollup cron.
  hourlyStats: defineTable({
    hourStart: v.number(),
    pageviews: v.number(),
    visitors: v.number(),
    bouncedSessions: v.number(),
    completedSessions: v.number(),
    totalDurationMs: v.number(),
    pages: v.record(v.string(), v.number()),
    referrers: v.record(v.string(), v.number()),
    aiSources: v.record(v.string(), v.number()),
    countries: v.record(v.string(), v.number()),
  }).index("by_hourStart", ["hourStart"]),

  // Pre-aggregated daily stats written exclusively by the single-writer rollup cron for long time windows.
  dailyStats: defineTable({
    dayStart: v.number(),
    pageviews: v.number(),
    visitors: v.number(),
    bouncedSessions: v.number(),
    completedSessions: v.number(),
    totalDurationMs: v.number(),
    pages: v.record(v.string(), v.number()),
    referrers: v.record(v.string(), v.number()),
    aiSources: v.record(v.string(), v.number()),
    countries: v.record(v.string(), v.number()),
  }).index("by_dayStart", ["dayStart"]),

  // Single-row watermark cursor maintained exclusively by the rollup cron.
  rollupCursor: defineTable({
    key: v.string(),
    lastPageViewCreatedAt: v.number(),
    lastSessionEndedAt: v.number(),
  }).index("by_key", ["key"]),
});
