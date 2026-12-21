import { eligibility } from "./eligibilityModel";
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
    // Public profile at /profile/<username>. Lowercase and unique, defaults to the GitHub
    // login or a slug of the name. X and LinkedIn here are public: the builder adds them
    // to their profile on purpose, unlike the admin-only LinkedIn on a submission.
    username: v.optional(v.string()),
    profileXHandle: v.optional(v.string()),
    profileLinkedinUrl: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_isAdmin", ["isAdmin"])
    .index("by_username", ["username"])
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
    .index("by_email", ["email"])
    .searchIndex("search_email", { searchField: "email" }),

  galleryApproval: defineTable({
    weekId: v.string(),
    closesAt: v.number(),
  }).index("by_weekId", ["weekId"]),

  // Gallery entries: one per builder per week. Only "approved" rows are public.
  submissions: defineTable({
    approvalWindow: v.optional(v.id("galleryApproval")),
    autoApproved: v.optional(v.boolean()),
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
    eligibility: v.optional(eligibility),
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
    .index("by_status", ["status"])
    .index("by_weeklyWinner", ["weeklyWinner"])
    .index("by_grandWinner", ["grandWinner"]),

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

  // Partner perks every participant gets. Codes live here and never in source, so the
  // public repo can't leak them. Only approved perks reach emails and profiles.
  perks: defineTable({
    partner: v.string(),
    offer: v.string(),
    howToClaim: v.string(),
    claimUrl: v.optional(v.string()),
    code: v.optional(v.string()),
    approved: v.boolean(),
    sortOrder: v.number(),
    updatedAt: v.number(),
  }).index("by_approved_and_sortOrder", ["approved", "sortOrder"]),

  // Single row holding the welcome email and its switches. Auto-send starts off and
  // turns itself off again whenever the welcome copy or a perk changes.
  emailSettings: defineTable({
    key: v.literal("main"),
    welcomeSubject: v.string(),
    welcomeBody: v.string(),
    welcomeAutoSend: v.boolean(),
    welcomeTestedAt: v.optional(v.number()),
    welcomeApprovedAt: v.optional(v.number()),
    // Separate one-time backfill email for earlier accounts, seeded from welcome copy.
    backfillSubject: v.optional(v.string()),
    backfillBody: v.optional(v.string()),
    backfillTestedAt: v.optional(v.number()),
    backfillApprovedAt: v.optional(v.number()),
    backfillSentAt: v.optional(v.number()),
    backfillSentCount: v.optional(v.number()),
    backfillArchived: v.optional(v.boolean()),
  }).index("by_key", ["key"]),

  // One row per email blast. Prize copy is typed in the admin and stored here, so an
  // unannounced prize never sits in git.
  emailCampaigns: defineTable({
    kind: v.union(v.literal("perks"), v.literal("prize")),
    weekId: v.optional(v.string()),
    // Optional winners to spotlight in a weekly prize email (links to /gallery?week=...).
    winnerSubmissionIds: v.optional(v.array(v.id("submissions"))),
    subject: v.string(),
    body: v.string(),
    status: v.union(
      v.literal("draft"),
      v.literal("approved"),
      v.literal("scheduled"),
      v.literal("sending"),
      v.literal("sent"),
    ),
    testedAt: v.optional(v.number()),
    approvedAt: v.optional(v.number()),
    scheduledFor: v.optional(v.number()),
    scheduledJobId: v.optional(v.id("_scheduled_functions")),
    sentAt: v.optional(v.number()),
    sentCount: v.optional(v.number()),
    dryRunAt: v.optional(v.number()),
    dryRunCount: v.optional(v.number()),
    updatedAt: v.number(),
  }),

  // People who joined after this feature shipped. Rows are only ever added by a new
  // sign-in or signup, so nobody who was already here can get a late welcome email.
  welcomeQueue: defineTable({
    email: v.string(),
    name: v.string(),
    source: v.union(v.literal("account"), v.literal("signup")),
    status: v.union(v.literal("queued"), v.literal("sent"), v.literal("skipped")),
    createdAt: v.number(),
    sentAt: v.optional(v.number()),
  })
    .index("by_status", ["status"])
    .index("by_email", ["email"]),

  // One row per email handed to Resend. (campaignId, email) is the no-duplicates check,
  // and the token is what an unsubscribe link carries instead of the address.
  emailLog: defineTable({
    email: v.string(),
    kind: v.union(
      v.literal("perks"),
      v.literal("prize"),
      v.literal("welcome"),
      v.literal("test"),
    ),
    campaignId: v.optional(v.id("emailCampaigns")),
    token: v.string(),
    resendId: v.optional(v.string()),
    status: v.union(
      v.literal("queued"),
      v.literal("sent"),
      v.literal("delivered"),
      v.literal("bounced"),
      v.literal("complained"),
      v.literal("failed"),
      v.literal("dry_run"),
    ),
    error: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_campaignId_and_email", ["campaignId", "email"])
    .index("by_resendId", ["resendId"])
    .index("by_token", ["token"])
    .index("by_status", ["status"]),

  // Addresses that must never be emailed again: they unsubscribed, bounced or complained.
  unsubscribes: defineTable({
    email: v.string(),
    reason: v.union(v.literal("link"), v.literal("bounce"), v.literal("complaint")),
    createdAt: v.number(),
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
