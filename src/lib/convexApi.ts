import { makeFunctionReference } from "convex/server";
import type { ConvexAuthApi } from "@convex-dev/auth/react";
import type { OauthProviderApi } from "@convex-dev/auth/methods/oauth/react";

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

// Sign-in and gallery references. Function names mirror convex/auth.ts, convex/users.ts
// and convex/submissions.ts.
export const authApi: ConvexAuthApi = {
  refreshSession: makeFunctionReference("auth:refreshSession") as ConvexAuthApi["refreshSession"],
  signOut: makeFunctionReference("auth:signOut") as ConvexAuthApi["signOut"],
  isAuthenticated: makeFunctionReference("auth:isAuthenticated") as ConvexAuthApi["isAuthenticated"],
};

export const githubSignInApi = {
  startSignInWithGithub: makeFunctionReference(
    "auth:startSignInWithGithub",
  ) as OauthProviderApi["startSignIn"],
  completeSignInWithGithub: makeFunctionReference(
    "auth:completeSignInWithGithub",
  ) as OauthProviderApi["completeSignIn"],
};

export const googleSignInApi = {
  startSignInWithGoogle: makeFunctionReference(
    "auth:startSignInWithGoogle",
  ) as OauthProviderApi["startSignIn"],
  completeSignInWithGoogle: makeFunctionReference(
    "auth:completeSignInWithGoogle",
  ) as OauthProviderApi["completeSignIn"],
};

export type Me = {
  name: string;
  avatarUrl: string | null;
  githubLogin: string | null;
  provider: "github" | "google";
  isAdmin: boolean;
};

export type SubmissionStatus = "pending" | "approved" | "rejected";

export type MySubmission = {
  weekId: string;
  title: string;
  summary: string;
  demoUrl: string;
  repoUrl: string;
  xHandle: string | null;
  linkedinUrl: string | null;
  teammateName: string | null;
  teammate: string | null;
  teammateLinkedinUrl: string | null;
  teammateEmail: string | null;
  stack: Array<string>;
  screenshotId: string | null;
  screenshotUrl: string | null;
  status: SubmissionStatus;
  updatedAt: number;
};

export type GalleryCard = {
  id: string;
  title: string;
  summary: string;
  demoUrl: string;
  repoUrl: string;
  xHandle: string | null;
  teammateName: string | null;
  teammate: string | null;
  stack: Array<string>;
  screenshotUrl: string | null;
  builderName: string;
  builderAvatarUrl: string | null;
  builderGithubLogin: string | null;
};

export type WeekWindows = {
  weeks: Array<{ weekId: string; opensAt: number; closesAt: number }>;
  testOpenWeek: string | null;
};

export type UpsertSubmissionArgs = {
  weekId: string;
  title: string;
  summary: string;
  demoUrl: string;
  repoUrl: string;
  xHandle?: string;
  linkedinUrl?: string;
  teammateName?: string;
  teammate?: string;
  teammateLinkedinUrl?: string;
  teammateEmail?: string;
  stack?: Array<string>;
  screenshotId?: string;
};

export type UpsertSubmissionResult =
  | { status: "saved" }
  | { status: "error"; message: string };

export const meRef = makeFunctionReference<"query", Record<string, never>, Me | null>("users:me");

export const weekWindowsRef = makeFunctionReference<
  "query",
  Record<string, never>,
  WeekWindows
>("submissions:weekWindows");

export const listByWeekRef = makeFunctionReference<
  "query",
  { weekId: string },
  Array<GalleryCard>
>("submissions:listByWeek");

export const mySubmissionsRef = makeFunctionReference<
  "query",
  Record<string, never>,
  Array<MySubmission>
>("submissions:mySubmissions");

export const generateUploadUrlRef = makeFunctionReference<
  "mutation",
  Record<string, never>,
  string
>("submissions:generateUploadUrl");

export const upsertMySubmissionRef = makeFunctionReference<
  "mutation",
  UpsertSubmissionArgs,
  UpsertSubmissionResult
>("submissions:upsertMySubmission");

export const deleteMySubmissionRef = makeFunctionReference<
  "mutation",
  { weekId: string },
  null
>("submissions:deleteMySubmission");

// Admin references. Every function behind these checks the caller is an admin on the server.
export type AdminUser = {
  id: string;
  name: string;
  avatarUrl: string | null;
  githubLogin: string | null;
  provider: "github" | "google";
  email: string | null;
  isAdmin: boolean;
  isYou: boolean;
  createdAt: number;
};

export type AdminSubmission = {
  id: string;
  title: string;
  summary: string;
  demoUrl: string;
  repoUrl: string;
  xHandle: string | null;
  linkedinUrl: string | null;
  teammateName: string | null;
  teammate: string | null;
  teammateLinkedinUrl: string | null;
  teammateEmail: string | null;
  stack: Array<string>;
  screenshotUrl: string | null;
  status: SubmissionStatus;
  rejectionReason?: string;
  weeklyWinner: boolean;
  grandWinner: boolean;
  builderName: string;
  builderEmail: string | null;
  builderGithubLogin: string | null;
  updatedAt: number;
};

export const adminListUsersRef = makeFunctionReference<
  "query",
  { search?: string; adminsOnly?: boolean },
  Array<AdminUser>
>("admin:listUsers");

export const adminSetAdminRef = makeFunctionReference<
  "mutation",
  { userId: string; isAdmin: boolean },
  null
>("admin:setAdmin");

export const adminListSubmissionsRef = makeFunctionReference<
  "query",
  { weekId: string },
  Array<AdminSubmission>
>("admin:listSubmissions");

export const adminSetSubmissionStatusRef = makeFunctionReference<
  "mutation",
  { id: string; status: SubmissionStatus; rejectionReason?: string },
  null
>("admin:setSubmissionStatus");

export const adminSetWinnerRef = makeFunctionReference<
  "mutation",
  { id: string; kind: "weekly" | "grand"; value: boolean },
  null
>("admin:setWinner");
