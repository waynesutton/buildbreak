import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Single-writer cron rolls append-only pageViews and sessionSummaries into hourly and daily buckets.
crons.interval("rollup analytics buckets", { minutes: 1 }, internal.analytics.rollupAnalytics, {});

// Expire idle activeSessions rows after 90 seconds so live globe counts stay fresh without wall-clock query filters.
crons.interval("prune idle active sessions", { minutes: 1 }, internal.analytics.pruneActiveSessions, {});

export default crons;
