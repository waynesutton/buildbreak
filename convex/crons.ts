import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Single-writer cron rolls append-only pageViews and sessionSummaries into hourly and daily buckets.
crons.interval("rollup analytics buckets", { minutes: 1 }, internal.analytics.rollupAnalytics, {});

// Expire idle activeSessions rows after 90 seconds so live globe counts stay fresh without wall-clock query filters.
crons.interval("prune idle active sessions", { minutes: 1 }, internal.analytics.pruneActiveSessions, {});

// Delete raw page views and session rows after 30 days. Hourly and daily totals are kept forever.
crons.cron("prune raw analytics", "30 9 * * *", internal.analytics.pruneRawAnalytics, {});

// Kick off an AI judging scan once per week right after that week's submission window closes.
crons.interval("auto scan closed weeks", { minutes: 15 }, internal.judging.runDeadlineAutoScans, {});

export default crons;
