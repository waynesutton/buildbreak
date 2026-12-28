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

/**
 * URL for a Convex HTTP route under /api. Production serves it on the same origin; the
 * Vite dev server doesn't proxy /api, so dev links go to the deployment's .convex.site.
 */
export function convexHttpUrl(path: string): string {
  const cloud = import.meta.env.DEV ? resolveConvexUrl() : null;
  if (!cloud) return "/api" + path;
  return cloud.replace(/\.convex\.cloud\/?$/, ".convex.site") + "/api" + path;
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
  username: string | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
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
  videoUrl: string | null;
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
  videoUrl: string | null;
  builderName: string;
  builderAvatarUrl: string | null;
  builderGithubLogin: string | null;
  builderUsername: string | null;
  isWeeklyWinner: boolean;
  isGrandWinner: boolean;
  createdAt: number;
  updatedAt: number;
};

export type PublishedWinner = {
  slotKey: string;
  weekId: string;
  kind: "weekly" | "grand";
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
  videoUrl: string | null;
  builderName: string;
  builderAvatarUrl: string | null;
  builderGithubLogin: string | null;
  builderUsername: string | null;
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
  videoUrl?: string;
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

export const approvedCountRef = makeFunctionReference<"query", { weekId: string }, number>(
  "submissions:approvedCount",
);
export const autoApprovalRef = makeFunctionReference<"query", { weekId: string }, boolean>(
  "admin:autoApproval",
);
export const setAutoApprovalRef = makeFunctionReference<
  "mutation", { weekId: string; enabled: boolean }, null
>("admin:setAutoApproval");

export const listByWeekRef = makeFunctionReference<
  "query",
  { weekId: string },
  Array<GalleryCard>
>("submissions:listByWeek");

export const listPublishedWinnersRef = makeFunctionReference<
  "query",
  Record<string, never>,
  Array<PublishedWinner>
>("submissions:listPublishedWinners");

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

// Public profiles at /profile/<username>. Only approved projects come back.
export type ProfileProject = {
  id: string;
  weekId: string;
  title: string;
  summary: string;
  demoUrl: string;
  repoUrl: string;
  teammateName: string | null;
  teammate: string | null;
  stack: Array<string>;
  screenshotUrl: string | null;
  videoUrl: string | null;
};

export type PublicProfile = {
  username: string;
  name: string;
  avatarUrl: string | null;
  githubLogin: string | null;
  xHandle: string | null;
  linkedinUrl: string | null;
  isMe: boolean;
  projects: Array<ProfileProject>;
};

export type MyProfileSettings = {
  username: string | null;
  xHandle: string | null;
  linkedinUrl: string | null;
  suggestedXHandle: string | null;
  suggestedLinkedinUrl: string | null;
};

export const profileByUsernameRef = makeFunctionReference<
  "query",
  { username: string },
  PublicProfile | null
>("profiles:byUsername");

export const myProfileRef = makeFunctionReference<
  "query",
  Record<string, never>,
  MyProfileSettings | null
>("profiles:mine");

export const updateMyProfileRef = makeFunctionReference<
  "mutation",
  { username: string; xHandle?: string; linkedinUrl?: string },
  { status: "saved"; username: string } | { status: "error"; message: string }
>("profiles:updateMine");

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
  videoUrl: string | null;
  status: SubmissionStatus;
  autoApproved?: boolean;
  eligibility?: import("../../convex/eligibilityModel").Eligibility;
  duplicates: string[];
  // The same app in an earlier week. Allowed, so it never flags or blocks an entry.
  repeat: import("../../convex/repeats").Repeat | null;
  rejectionReason?: string;
  weeklyWinner: boolean;
  grandWinner: boolean;
  builderName: string;
  builderEmail: string | null;
  builderGithubLogin: string | null;
  createdAt: number;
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

export const adminCheckEligibilityRef = makeFunctionReference<
  "mutation",
  { weekId: string; id?: string },
  null
>("admin:checkEligibility");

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

// AI judging, judge votes, and Winners handoff references (admin-only on server).
export type CriteriaScore = { score: number; reason: string };

export type AiReview = {
  submissionId: string;
  scannedSubmissionUpdatedAt: number;
  status: "queued" | "running" | "completed" | "failed";
  model: string | null;
  scannedAt: number;
  error: string | null;
  repoStatus: "ok" | "not_found_or_private" | "error" | null;
  liveUrlStatus: "ok" | "error" | "unknown" | null;
  liveUrlCode: number | null;
  hasHackathonMd: boolean;
  hackathonSummary: string | null;
  hasBeforeBuildBreakEntry: boolean;
  earliestCommitAt: string | null;
  preEventWarning: boolean;
  verifiedPartners: Array<{ id: string; kind: "app_code" | "build_tooling" }>;
  claimedButUnverified: Array<string>;
  detectedButUnclaimed: Array<string>;
  criteriaScores: {
    stack: CriteriaScore;
    idea: CriteriaScore;
    submission: CriteriaScore;
    quality: CriteriaScore;
  } | null;
  overallScore: number | null;
  summary: string | null;
  strengths: Array<string>;
  redFlags: Array<string>;
};

export type WeekAiSummary = {
  recommendedSubmissionId: string | null;
  runnerUpIds: Array<string>;
  rationale: string | null;
  model: string | null;
  generatedAt: number | null;
  submissionCount: number;
  autoScanTriggeredAt: number | null;
};

export type JudgeVoteSummary = {
  submissionId: string;
  count: number;
  myVote: boolean;
  myNote: string | null;
  voters: Array<{ judgeId: string; name: string; isYou: boolean; votedAt: number; note: string | null }>;
};

export type WeekJudgingData = {
  reviews: Array<AiReview>;
  summary: WeekAiSummary | null;
  votes: Array<JudgeVoteSummary>;
  winnerPublished: boolean;
  grandPublished: boolean;
};

export type AdminWinnerSlot = {
  slotKey: string;
  kind: "weekly" | "grand";
  published: boolean;
  publishedAt: number | null;
  winner: {
    id: string;
    weekId: string;
    title: string;
    summary: string;
    demoUrl: string;
    repoUrl: string;
    screenshotUrl: string | null;
    videoUrl: string | null;
    stack: Array<string>;
    builderName: string;
    builderEmail: string | null;
    builderGithubLogin: string | null;
    xHandle: string | null;
    linkedinUrl: string | null;
    teammateName: string | null;
    teammateEmail: string | null;
    teammate: string | null;
    teammateLinkedinUrl: string | null;
    aiScore: number | null;
    aiSummary: string | null;
    hasHackathonMd: boolean;
    verifiedPartners: Array<string>;
    fulfillment: {
      winnerNotifiedAt: number | null;
      convexPrizeSentAt: number | null;
      partnerCreditsSentAt: number | null;
      opsNotes: string;
    };
  } | null;
};

export const judgingWeekDataRef = makeFunctionReference<
  "query",
  { weekId: string },
  WeekJudgingData
>("judging:getWeekJudgingData");

export const judgingToggleVoteRef = makeFunctionReference<
  "mutation",
  { submissionId: string; vote: boolean; note?: string },
  null
>("judging:toggleVote");

export const judgingStartWeekScanRef = makeFunctionReference<
  "mutation",
  { weekId: string; rescanAll?: boolean },
  { queued: number }
>("judging:startWeekAiScan");

export const judgingRescanSubmissionRef = makeFunctionReference<
  "mutation",
  { submissionId: string },
  null
>("judging:rescanSubmission");

export const judgingRegenerateWeekPickRef = makeFunctionReference<
  "mutation",
  { weekId: string },
  null
>("judging:regenerateWeekAiPick");

export const judgingListWinnersRef = makeFunctionReference<
  "query",
  Record<string, never>,
  Array<AdminWinnerSlot>
>("judging:listWinners");

export const judgingSetWinnerPublishedRef = makeFunctionReference<
  "mutation",
  { slotKey: string; published: boolean },
  null
>("judging:setWinnerPublished");

export const judgingUpdateFulfillmentRef = makeFunctionReference<
  "mutation",
  {
    submissionId: string;
    winnerNotified?: boolean;
    convexPrizeSent?: boolean;
    partnerCreditsSent?: boolean;
    opsNotes?: string;
  },
  null
>("judging:updateWinnerFulfillment");

// X posts for picked winners. Super admins only on the server.
export type WinnerPost = {
  slotKey: string;
  submissionId: string;
  text: string | null;
  length: number;
  startedAt: number | null;
  error: string | null;
};

export const winnerPostsListRef = makeFunctionReference<
  "query",
  Record<string, never>,
  Array<WinnerPost>
>("winnerPosts:list");

export const winnerPostsWriteRef = makeFunctionReference<
  "mutation",
  { submissionId: string },
  null
>("winnerPosts:write");

export const winnerPostsWriteMissingRef = makeFunctionReference<
  "mutation",
  Record<string, never>,
  number
>("winnerPosts:writeMissing");

// Prize checklist per week. Only super admins edit it or see weeks without a winner.
export type PrizeChecklist = {
  slotKey: string;
  submissionId: string | null;
  items: Array<{ id: string; partner: string; prize: string; sentAt: number | null }>;
};

export const prizeChecklistListRef = makeFunctionReference<
  "query",
  Record<string, never>,
  Array<PrizeChecklist>
>("prizeChecklist:list");

export const prizeChecklistSetSentRef = makeFunctionReference<
  "mutation",
  { slotKey: string; submissionId: string; itemId: string; sent: boolean },
  null
>("prizeChecklist:setSent");

export const prizeChecklistSaveRef = makeFunctionReference<
  "mutation",
  { slotKey: string; text: string },
  null
>("prizeChecklist:saveList");

// Email and perks references. Every function behind these checks the caller is a super
// admin on the server, except perksListMineRef, which any signed-in builder can read.
export type Perk = {
  id: string;
  partner: string;
  offer: string;
  howToClaim: string;
  claimUrl: string | null;
  code: string | null;
};

export type AdminPerk = Perk & { approved: boolean; updatedAt: number };

export type PerkInput = Omit<Perk, "id"> & { id?: string };

export type CampaignStatus = "draft" | "approved" | "scheduled" | "sending" | "sent";

export type EmailWinnerOption = {
  id: string;
  weekId: string;
  label: string;
  title: string;
  builder: string;
  status: SubmissionStatus;
};

export type EmailCampaign = {
  id: string;
  kind: "perks" | "prize";
  weekId: string | null;
  winnerSubmissionIds: Array<string>;
  subject: string;
  body: string;
  status: CampaignStatus;
  testedAt: number | null;
  scheduledFor: number | null;
  sentAt: number | null;
  sentCount: number | null;
  dryRunAt: number | null;
  dryRunCount: number | null;
  updatedAt: number;
};

export type EmailState = {
  live: boolean;
  hasApiKey: boolean;
  hasWebhookSecret: boolean;
  from: string;
  replyTo: string | null;
  welcome: {
    subject: string;
    body: string;
    autoSend: boolean;
    testedAt: number | null;
    approvedAt: number | null;
    queued: number;
    sentCount: number;
    queue: Array<{ email: string; name: string; source: "account" | "signup"; createdAt: number }>;
    recentSent: Array<{ email: string; sentAt: number }>;
  };
  backfill: {
    subject: string;
    body: string;
    testedAt: number | null;
    approvedAt: number | null;
    sentAt: number | null;
    sentCount: number | null;
    archived: boolean;
    eligibleCount: number;
  };
  campaigns: Array<EmailCampaign>;
  availableWinners: Array<EmailWinnerOption>;
  recent: Array<{ email: string; kind: string; status: string; error: string | null; createdAt: number }>;
  problems: Array<{ email: string; status: string; error: string | null; updatedAt: number }>;
  unsubscribed: number;
};

type NoArgs = Record<string, never>;
const emailMutation = <Args extends Record<string, unknown>>(name: string) =>
  makeFunctionReference<"mutation", Args, null>("email:" + name);

export const perksListMineRef = makeFunctionReference<"query", NoArgs, Array<Perk>>("perks:listMine");
export const perksListRef = makeFunctionReference<"query", NoArgs, Array<AdminPerk>>("perks:list");
export const perksSaveRef = makeFunctionReference<"mutation", PerkInput, null>("perks:save");
export const perksSetApprovedRef = makeFunctionReference<
  "mutation",
  { id: string; approved: boolean },
  null
>("perks:setApproved");
export const perksRemoveRef = makeFunctionReference<"mutation", { id: string }, null>("perks:remove");

export const emailStateRef = makeFunctionReference<"query", NoArgs, EmailState>("email:state");
export const emailRecipientEstimateRef = makeFunctionReference<
  "query",
  NoArgs,
  { count: number; capped: boolean }
>("email:recipientEstimate");
export const emailPreviewRef = makeFunctionReference<
  "query",
  { id?: string; mode?: "welcome" | "backfill" },
  { subject: string; html: string; text: string } | null
>("email:preview");
export const emailCreateCampaignRef = makeFunctionReference<
  "mutation",
  { kind: "perks" | "prize"; weekId?: string },
  string
>("email:createCampaign");
export const emailUpdateCampaignRef = emailMutation<{ id: string; subject: string; body: string }>("updateCampaign");
export const emailUpdateCampaignWinnersRef = emailMutation<{
  id: string;
  winnerSubmissionIds: Array<string>;
}>("updateCampaignWinners");
export const emailDeleteCampaignRef = emailMutation<{ id: string }>("deleteCampaign");
export const emailSendTestRef = emailMutation<{ id?: string; mode?: "welcome" | "backfill" }>("sendTest");
export const emailApproveCampaignRef = emailMutation<{ id: string }>("approveCampaign");
export const emailSendCampaignNowRef = emailMutation<{ id: string }>("sendCampaignNow");
export const emailScheduleCampaignRef = emailMutation<{ id: string; sendAt: number }>("scheduleCampaign");
export const emailCancelScheduleRef = emailMutation<{ id: string }>("cancelSchedule");
export const emailResumeCampaignRef = emailMutation<{ id: string }>("resumeCampaign");
export const emailUpdateWelcomeRef = emailMutation<{ subject: string; body: string }>("updateWelcome");
export const emailApproveWelcomeRef = emailMutation<NoArgs>("approveWelcome");
export const emailSetWelcomeAutoSendRef = emailMutation<{ on: boolean }>("setWelcomeAutoSend");
export const emailSendQueuedWelcomesRef = emailMutation<NoArgs>("sendQueuedWelcomes");
export const emailUpdateBackfillRef = emailMutation<{ subject: string; body: string }>("updateBackfill");
export const emailApproveBackfillRef = emailMutation<NoArgs>("approveBackfill");
export const emailSendBackfillNowRef = emailMutation<NoArgs>("sendBackfillNow");
export const emailArchiveBackfillRef = emailMutation<NoArgs>("archiveBackfill");
export const emailPreviewWinnerRef = makeFunctionReference<
  "query",
  { subject: string; body: string },
  { subject: string; html: string; text: string }
>("email:previewWinnerEmail");
export const emailSendWinnerTestRef = emailMutation<{ subject: string; body: string }>("sendWinnerEmailTest");
export const emailSendWinnerRef = makeFunctionReference<
  "mutation",
  { submissionId: string; subject: string; body: string; includeTeammate: boolean },
  { recipients: Array<string>; dryRun: boolean }
>("email:sendWinnerEmail");
