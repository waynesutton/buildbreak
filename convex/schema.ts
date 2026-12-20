import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // One row per signed-in builder, created by Convex Auth on first sign-in. No email here:
  // the verified email stays inside the auth components.
  users: defineTable({
    name: v.string(),
    avatarUrl: v.optional(v.string()),
    githubLogin: v.optional(v.string()),
    provider: v.union(v.literal("github"), v.literal("google")),
    // Admins review submissions, pick winners and manage other admins.
    isAdmin: v.optional(v.boolean()),
    createdAt: v.number(),
  })
    .index("by_isAdmin", ["isAdmin"])
    .searchIndex("search_name", { searchField: "name" })
    .searchIndex("search_githubLogin", { searchField: "githubLogin" }),

  // Private contact details, kept apart from users so a public query that joins users
  // can never return an email. Only admin functions read this table.
  userContacts: defineTable({
    userId: v.id("users"),
    email: v.string(),
    emailVerified: v.boolean(),
  })
    .index("by_userId", ["userId"])
    .searchIndex("search_email", { searchField: "email" }),

  // Gallery entries: one per builder per week. Only "approved" rows are public.
  submissions: defineTable({
    userId: v.id("users"),
    weekId: v.string(),
    title: v.string(),
    summary: v.string(),
    demoUrl: v.string(),
    repoUrl: v.string(),
    screenshotId: v.optional(v.id("_storage")),
    // Builder's own links. X is public on the gallery card, LinkedIn is admin-only.
    xHandle: v.optional(v.string()),
    linkedinUrl: v.optional(v.string()),
    // Teams are two people max, so one optional teammate. `teammate` is their X handle.
    teammateName: v.optional(v.string()),
    teammate: v.optional(v.string()),
    teammateLinkedinUrl: v.optional(v.string()),
    // Admin-only, so judges can reach both people on a winning team.
    teammateEmail: v.optional(v.string()),
    // Partner ids the builder says the app uses, from the homepage partner list.
    stack: v.optional(v.array(v.string())),
    rejectionReason: v.optional(v.string()),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("rejected"),
    ),
    // Judges' picks. Admin-only until winners are announced: no public query returns them.
    weeklyWinner: v.optional(v.boolean()),
    grandWinner: v.optional(v.boolean()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_userId_and_weekId", ["userId", "weekId"])
    .index("by_weekId", ["weekId"])
    .index("by_weekId_and_status", ["weekId", "status"])
    .index("by_status", ["status"]),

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
