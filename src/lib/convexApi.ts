import { makeFunctionReference } from "convex/server";

// Typed function references work cleanly both before and after `npx convex dev` codegen.
export type SubmitSignupArgs = {
  name: string;
  email: string;
  twitterHandle: string;
  notifyUpdates: boolean;
  partnerOptIn: boolean;
};

export type SubmitSignupResult = {
  status: "created" | "updated";
  id: string;
  twitterHandle: string;
};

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

export type TrackPageViewArgs = {
  sessionKey: string;
  path: string;
  referrer?: string;
  country?: string;
  city?: string;
  lat: number;
  lon: number;
};

export type HeartbeatArgs = {
  sessionKey: string;
  path: string;
  country?: string;
  city?: string;
  lat: number;
  lon: number;
};

export type BreakdownItem = {
  key: string;
  count: number;
  share: number;
};

export type LiveNode = {
  id: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
  path: string;
  lastSeenAt: number;
};

export type TimelineBucket = {
  ts: number;
  pageviews: number;
  visitors: number;
};

export type StatsResponse = {
  liveCount: number;
  visitors: number;
  pageviews: number;
  bounceRate: number;
  avgVisitSeconds: number;
  aiSharePercent: number;
  timeline: Array<TimelineBucket>;
  topPages: Array<BreakdownItem>;
  referrers: Array<BreakdownItem>;
  aiReferrals: Array<BreakdownItem>;
  countries: Array<BreakdownItem>;
  liveNodes: Array<LiveNode>;
};

export const submitSignupRef = makeFunctionReference<
  "mutation",
  SubmitSignupArgs,
  SubmitSignupResult
>("signups:submitSignup");

export const getSignupCountRef = makeFunctionReference<
  "query",
  Record<string, never>,
  number
>("signups:getSignupCount");

export const trackPageViewRef = makeFunctionReference<
  "mutation",
  TrackPageViewArgs,
  null
>("analytics:trackPageView");

export const heartbeatRef = makeFunctionReference<
  "mutation",
  HeartbeatArgs,
  null
>("analytics:heartbeat");

export const getStatsRef = makeFunctionReference<
  "query",
  { range: StatsRange; anchorHourMs: number },
  StatsResponse
>("analytics:getStats");

/**
 * Resolve the Convex deployment URL from VITE_CONVEX_URL or from a .convex.site host.
 */
export function resolveConvexUrl(): string | null {
  const fromEnv = import.meta.env.VITE_CONVEX_URL?.trim();
  if (fromEnv) {
    return fromEnv;
  }
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host.endsWith(".convex.site")) {
      return `https://${host.replace(/\.convex\.site$/, ".convex.cloud")}`;
    }
  }
  return null;
}
