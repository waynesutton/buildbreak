import { Resend, vOnEmailEventArgs } from "@convex-dev/resend";
import { ConvexError, v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  env,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import {
  PERKS_DEFAULT,
  SITE_URL,
  WELCOME_DEFAULT,
  prizeDefault,
  renderEmail,
  type EmailKind,
  type EmailPerk,
  type EmailWinner,
} from "./emailTemplates";
import { WEEK_WINDOWS } from "./submissions";
import { requireSuperAdmin } from "./superAdmin";

const FROM = "Build Break <buildbreak@startups.convex.dev>";
const BATCH = 40;
const SUBJECT_MAX = 150;
const BODY_MAX = 5000;
const ESTIMATE_CAP = 2000;
const MAX_SCHEDULE_AHEAD_MS = 60 * 24 * 3600000;

// testMode is the component's own guard. Ours is EMAIL_SENDING, checked in deliver(),
// so the component is never even called unless the deployment is set to live.
export const resend: Resend = new Resend(components.resend, {
  apiKey: env.RESEND_API_KEY ?? "",
  webhookSecret: env.RESEND_WEBHOOK_SECRET ?? "",
  testMode: false,
  onEmailEvent: internal.email.onEmailEvent,
});

function isLive(): boolean {
  return env.EMAIL_SENDING === "live";
}

// ConvexError keeps the message readable in the admin on production deployments.
function fail(message: string): ConvexError<string> {
  return new ConvexError(message);
}

function cleanCopy(subject: string, body: string) {
  const cleanSubject = subject.trim();
  const cleanBody = body.trim();
  if (cleanSubject.length < 1 || cleanSubject.length > SUBJECT_MAX) {
    throw fail(`Enter a subject of 1 to ${SUBJECT_MAX} characters.`);
  }
  if (cleanBody.length < 1 || cleanBody.length > BODY_MAX) {
    throw fail(`Enter a message of 1 to ${BODY_MAX} characters.`);
  }
  return { subject: cleanSubject, body: cleanBody };
}

type Settings = Pick<
  Doc<"emailSettings">,
  | "welcomeSubject"
  | "welcomeBody"
  | "welcomeAutoSend"
  | "welcomeTestedAt"
  | "welcomeApprovedAt"
  | "backfillSubject"
  | "backfillBody"
  | "backfillTestedAt"
  | "backfillApprovedAt"
  | "backfillSentAt"
  | "backfillSentCount"
  | "backfillArchived"
>;

async function settingsRow(ctx: QueryCtx | MutationCtx) {
  return await ctx.db
    .query("emailSettings")
    .withIndex("by_key", (q) => q.eq("key", "main"))
    .unique();
}

async function getSettings(ctx: QueryCtx | MutationCtx): Promise<Settings> {
  const row = await settingsRow(ctx);
  return row ?? {
    welcomeSubject: WELCOME_DEFAULT.subject,
    welcomeBody: WELCOME_DEFAULT.body,
    welcomeAutoSend: false,
  };
}

async function patchSettings(ctx: MutationCtx, fields: Partial<Settings>) {
  const row = await settingsRow(ctx);
  if (row !== null) {
    await ctx.db.patch("emailSettings", row._id, fields);
    return;
  }
  await ctx.db.insert("emailSettings", {
    key: "main",
    welcomeSubject: WELCOME_DEFAULT.subject,
    welcomeBody: WELCOME_DEFAULT.body,
    welcomeAutoSend: false,
    ...fields,
  });
}

async function approvedPerks(ctx: QueryCtx | MutationCtx): Promise<Array<EmailPerk>> {
  const rows = await ctx.db
    .query("perks")
    .withIndex("by_approved_and_sortOrder", (q) => q.eq("approved", true))
    .take(50);
  return rows.map(({ partner, offer, howToClaim, claimUrl, code }) => ({
    partner, offer, howToClaim, claimUrl, code,
  }));
}

async function isSuppressed(ctx: QueryCtx | MutationCtx, email: string): Promise<boolean> {
  const row = await ctx.db
    .query("unsubscribes")
    .withIndex("by_email", (q) => q.eq("email", email))
    .first();
  return row !== null;
}

function unsubscribeUrl(token: string): string {
  return `${env.CONVEX_SITE_URL}/api/unsubscribe?t=${token}`;
}

function winnerLabel(weekId: string, grandWinner: boolean | undefined): string {
  if (grandWinner) return "Grand Prize winner";
  const index = WEEK_WINDOWS.findIndex((w) => w.weekId === weekId);
  return index >= 0 ? `Week ${index + 1} winner` : "Weekly winner";
}

function formatBuilder(name: string, teammateName?: string): string {
  const mate = teammateName?.trim();
  return mate ? `${name} & ${mate}` : name;
}

async function listPickedWinners(ctx: QueryCtx | MutationCtx) {
  const [weekly, grand] = await Promise.all([
    ctx.db
      .query("submissions")
      .withIndex("by_weeklyWinner", (q) => q.eq("weeklyWinner", true))
      .take(20),
    ctx.db
      .query("submissions")
      .withIndex("by_grandWinner", (q) => q.eq("grandWinner", true))
      .take(10),
  ]);
  const byId = new Map<Id<"submissions">, Doc<"submissions">>();
  for (const row of [...weekly, ...grand]) byId.set(row._id, row);
  const rows = [...byId.values()].sort((a, b) => {
    if (Boolean(a.grandWinner) !== Boolean(b.grandWinner)) return a.grandWinner ? 1 : -1;
    return a.weekId.localeCompare(b.weekId);
  });
  return await Promise.all(
    rows.map(async (sub) => {
      const user = await ctx.db.get("users", sub.userId);
      const builder = formatBuilder(user?.name ?? "Builder", sub.teammateName);
      return {
        id: sub._id,
        weekId: sub.weekId,
        label: winnerLabel(sub.weekId, sub.grandWinner),
        title: sub.title,
        builder,
        status: sub.status,
      };
    }),
  );
}

async function resolveCampaignWinners(
  ctx: QueryCtx | MutationCtx,
  ids: Array<Id<"submissions">> | undefined,
): Promise<Array<EmailWinner>> {
  if (!ids || ids.length === 0) return [];
  const winners: Array<EmailWinner> = [];
  for (const id of ids) {
    const sub = await ctx.db.get("submissions", id);
    if (sub === null || (!sub.weeklyWinner && !sub.grandWinner)) continue;
    const user = await ctx.db.get("users", sub.userId);
    winners.push({
      label: winnerLabel(sub.weekId, sub.grandWinner),
      title: sub.title,
      summary: sub.summary,
      builder: formatBuilder(user?.name ?? "Builder", sub.teammateName),
      builderProfileUrl: user?.username ? `${SITE_URL}/profile/${user.username}` : undefined,
      galleryUrl: `${SITE_URL}/gallery?week=${encodeURIComponent(sub.weekId)}`,
      demoUrl: sub.demoUrl,
      repoUrl: sub.repoUrl,
    });
  }
  return winners;
}

function render(
  kind: EmailKind,
  subject: string,
  body: string,
  perks: Array<EmailPerk>,
  token: string,
  winners: Array<EmailWinner> = [],
) {
  return renderEmail({
    kind,
    subject,
    body,
    perks,
    winners,
    unsubscribeUrl: unsubscribeUrl(token),
    footerAddress: env.EMAIL_FOOTER_ADDRESS,
  });
}

/** The only place an email leaves the app. In a dry run it writes a log row and stops. */
async function deliver(
  ctx: MutationCtx,
  args: {
    email: string;
    kind: EmailKind;
    logKind: Doc<"emailLog">["kind"];
    campaignId?: Id<"emailCampaigns">;
    subject: string;
    body: string;
    perks: Array<EmailPerk>;
    winners?: Array<EmailWinner>;
  },
): Promise<void> {
  const token = crypto.randomUUID();
  const now = Date.now();
  const log = {
    email: args.email,
    kind: args.logKind,
    campaignId: args.campaignId,
    token,
    createdAt: now,
    updatedAt: now,
  };
  if (!isLive()) {
    await ctx.db.insert("emailLog", { ...log, status: "dry_run" });
    return;
  }
  const { html, text } = render(
    args.kind,
    args.subject,
    args.body,
    args.perks,
    token,
    args.winners ?? [],
  );
  const url = unsubscribeUrl(token);
  const resendId = await resend.sendEmail(ctx, {
    from: FROM,
    to: args.email,
    subject: args.subject,
    html,
    text,
    replyTo: env.EMAIL_REPLY_TO ? [env.EMAIL_REPLY_TO] : undefined,
    headers: [
      { name: "List-Unsubscribe", value: `<${url}>` },
      { name: "List-Unsubscribe-Post", value: "List-Unsubscribe=One-Click" },
    ],
  });
  await ctx.db.insert("emailLog", { ...log, resendId, status: "queued" });
}

function requireKeyIfLive() {
  if (isLive() && !env.RESEND_API_KEY) throw fail("RESEND_API_KEY is not set on this deployment.");
}

// ---------------------------------------------------------------------------
// Welcome email
// ---------------------------------------------------------------------------

/**
 * Called from the two places a brand-new person can appear: a first sign-in and a new
 * signup. People who were here before this shipped never reach this function.
 */
export async function queueWelcome(
  ctx: MutationCtx,
  args: { email: string; name: string; source: "account" | "signup" },
): Promise<void> {
  const email = args.email.trim().toLowerCase();
  const queued = await ctx.db
    .query("welcomeQueue")
    .withIndex("by_email", (q) => q.eq("email", email))
    .first();
  if (queued !== null) return;
  const id = await ctx.db.insert("welcomeQueue", {
    email,
    name: args.name.slice(0, 120),
    source: args.source,
    status: "queued",
    createdAt: Date.now(),
  });
  const settings = await getSettings(ctx);
  if (settings.welcomeAutoSend && settings.welcomeApprovedAt !== undefined) {
    // Scheduled rather than inline so a mail problem can never fail a sign-in.
    await ctx.scheduler.runAfter(0, internal.email.sendWelcome, { id });
  }
}

/** Auto-send and approval both drop whenever what the welcome email says can change. */
async function pauseWelcome(ctx: MutationCtx) {
  const row = await settingsRow(ctx);
  if (row === null) return;
  await ctx.db.patch("emailSettings", row._id, {
    welcomeAutoSend: false,
    welcomeTestedAt: undefined,
    welcomeApprovedAt: undefined,
    ...(row.backfillSentAt === undefined
      ? { backfillTestedAt: undefined, backfillApprovedAt: undefined }
      : {}),
  });
}

/** A perk edit changes two emails, so both go back to needing a fresh test and approval. */
export async function onPerksChanged(ctx: MutationCtx): Promise<void> {
  await pauseWelcome(ctx);
  const campaigns = await ctx.db.query("emailCampaigns").order("desc").take(100);
  for (const campaign of campaigns) {
    if (campaign.kind !== "perks") continue;
    if (campaign.status === "sending" || campaign.status === "sent") continue;
    if (campaign.scheduledJobId !== undefined) await ctx.scheduler.cancel(campaign.scheduledJobId);
    await ctx.db.patch("emailCampaigns", campaign._id, {
      status: "draft",
      testedAt: undefined,
      approvedAt: undefined,
      scheduledFor: undefined,
      scheduledJobId: undefined,
      updatedAt: Date.now(),
    });
  }
}

async function sendWelcomeRow(
  ctx: MutationCtx,
  row: Doc<"welcomeQueue">,
  settings: Settings,
  perks: Array<EmailPerk>,
): Promise<void> {
  if (await isSuppressed(ctx, row.email)) {
    await ctx.db.patch("welcomeQueue", row._id, { status: "skipped" });
    return;
  }
  await deliver(ctx, {
    email: row.email,
    kind: "welcome",
    logKind: "welcome",
    subject: settings.welcomeSubject,
    body: settings.welcomeBody,
    perks,
  });
  // A dry run leaves the row queued so the real welcome still goes out later.
  if (isLive()) await ctx.db.patch("welcomeQueue", row._id, { status: "sent", sentAt: Date.now() });
}

export const sendWelcome = internalMutation({
  args: { id: v.id("welcomeQueue") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await ctx.db.get("welcomeQueue", args.id);
    const settings = await getSettings(ctx);
    // Re-checked here because approval can be pulled between scheduling and running.
    if (row === null || row.status !== "queued") return null;
    if (!settings.welcomeAutoSend || settings.welcomeApprovedAt === undefined) return null;
    await sendWelcomeRow(ctx, row, settings, await approvedPerks(ctx));
    return null;
  },
});

export const sendWelcomeBatch = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const settings = await getSettings(ctx);
    if (settings.welcomeApprovedAt === undefined) return null;
    const rows = await ctx.db
      .query("welcomeQueue")
      .withIndex("by_status", (q) => q.eq("status", "queued"))
      .take(BATCH);
    const perks = await approvedPerks(ctx);
    for (const row of rows) await sendWelcomeRow(ctx, row, settings, perks);
    // Dry-run rows stay queued, so only a live run loops to the next batch.
    if (rows.length === BATCH && isLive()) {
      await ctx.scheduler.runAfter(0, internal.email.sendWelcomeBatch, {});
    }
    return null;
  },
});

export const updateWelcome = mutation({
  args: { subject: v.string(), body: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    const copy = cleanCopy(args.subject, args.body);
    await patchSettings(ctx, {
      welcomeSubject: copy.subject,
      welcomeBody: copy.body,
      welcomeAutoSend: false,
      welcomeTestedAt: undefined,
      welcomeApprovedAt: undefined,
    });
    return null;
  },
});

export const approveWelcome = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    const settings = await getSettings(ctx);
    if (settings.welcomeTestedAt === undefined) throw fail("Send yourself a test first.");
    await patchSettings(ctx, { welcomeApprovedAt: Date.now() });
    return null;
  },
});

export const setWelcomeAutoSend = mutation({
  args: { on: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    const settings = await getSettings(ctx);
    if (args.on && settings.welcomeApprovedAt === undefined) {
      throw fail("Approve the welcome email before turning on auto-send.");
    }
    if (args.on) requireKeyIfLive();
    await patchSettings(ctx, { welcomeAutoSend: args.on });
    return null;
  },
});

/** Sends the welcome email to everyone waiting in the queue. Manual, one click. */
export const sendQueuedWelcomes = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    const settings = await getSettings(ctx);
    if (settings.welcomeApprovedAt === undefined) throw fail("Approve the welcome email first.");
    requireKeyIfLive();
    await ctx.scheduler.runAfter(0, internal.email.sendWelcomeBatch, {});
    return null;
  },
});

/**
 * Separate one-time backfill email for verified accounts created before welcome emails
 * went live. Uses the current welcome email as its starting template so Wayne can
 * customize the copy without touching or pausing the live welcome auto-send.
 */
export const updateBackfill = mutation({
  args: { subject: v.string(), body: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    const settings = await getSettings(ctx);
    if (settings.backfillSentAt !== undefined) throw fail("The one-time backfill email has already been sent.");
    const copy = cleanCopy(args.subject, args.body);
    await patchSettings(ctx, {
      backfillSubject: copy.subject,
      backfillBody: copy.body,
      backfillTestedAt: undefined,
      backfillApprovedAt: undefined,
    });
    return null;
  },
});

export const approveBackfill = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    const settings = await getSettings(ctx);
    if (settings.backfillSentAt !== undefined) throw fail("The one-time backfill email has already been sent.");
    if (settings.backfillTestedAt === undefined) throw fail("Send yourself a test first.");
    await patchSettings(ctx, { backfillApprovedAt: Date.now() });
    return null;
  },
});

export const sendBackfillNow = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    const settings = await getSettings(ctx);
    if (settings.backfillSentAt !== undefined) throw fail("The one-time backfill email has already been sent.");
    if (settings.backfillApprovedAt === undefined) throw fail("Approve the backfill email before sending it.");
    requireKeyIfLive();
    const subject = settings.backfillSubject ?? settings.welcomeSubject;
    const body = settings.backfillBody ?? settings.welcomeBody;
    if (isLive()) {
      await patchSettings(ctx, {
        backfillSubject: subject,
        backfillBody: body,
        backfillSentAt: Date.now(),
        backfillSentCount: 0,
      });
    }
    await ctx.scheduler.runAfter(0, internal.email.sendBackfillBatch, {
      cursor: null,
      subject,
      body,
    });
    return null;
  },
});

export const archiveBackfill = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    const settings = await getSettings(ctx);
    if (settings.backfillSentAt === undefined) throw fail("Send the backfill email before archiving it.");
    await patchSettings(ctx, { backfillArchived: true });
    return null;
  },
});

export const sendBackfillBatch = internalMutation({
  args: {
    cursor: v.union(v.string(), v.null()),
    subject: v.string(),
    body: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const live = isLive();
    const perks = await approvedPerks(ctx);
    const page = await ctx.db
      .query("userContacts")
      .paginate({ numItems: BATCH, cursor: args.cursor });
    const now = Date.now();
    let count = 0;
    const seen = new Set<string>();
    for (const contact of page.page) {
      if (!contact.emailVerified) continue;
      const email = contact.email.trim().toLowerCase();
      if (!email || seen.has(email)) continue;
      seen.add(email);
      const existing = await ctx.db
        .query("welcomeQueue")
        .withIndex("by_email", (q) => q.eq("email", email))
        .first();
      if (existing !== null) continue;
      if (await isSuppressed(ctx, email)) continue;
      await deliver(ctx, {
        email,
        kind: "welcome",
        logKind: "welcome",
        subject: args.subject,
        body: args.body,
        perks,
      });
      if (live) {
        const user = await ctx.db.get("users", contact.userId);
        await ctx.db.insert("welcomeQueue", {
          email,
          name: (user?.name ?? "").slice(0, 120),
          source: "account",
          status: "sent",
          createdAt: now,
          sentAt: now,
        });
      }
      count += 1;
    }
    if (live && count > 0) {
      const settings = await getSettings(ctx);
      await patchSettings(ctx, {
        backfillSentCount: (settings.backfillSentCount ?? 0) + count,
      });
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.email.sendBackfillBatch, {
        cursor: page.continueCursor,
        subject: args.subject,
        body: args.body,
      });
    }
    return null;
  },
});

// ---------------------------------------------------------------------------
// Campaigns: the participant perks email and the weekly prize emails
// ---------------------------------------------------------------------------

async function editableCampaign(ctx: MutationCtx, id: Id<"emailCampaigns">) {
  const campaign = await ctx.db.get("emailCampaigns", id);
  if (campaign === null) throw fail("That email no longer exists.");
  return campaign;
}

export const createCampaign = mutation({
  args: {
    kind: v.union(v.literal("perks"), v.literal("prize")),
    weekId: v.optional(v.string()),
  },
  returns: v.id("emailCampaigns"),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    let copy = PERKS_DEFAULT;
    let weekId: string | undefined;
    if (args.kind === "prize") {
      const index = WEEK_WINDOWS.findIndex((w) => w.weekId === args.weekId);
      if (index === -1) throw fail("Pick a week.");
      weekId = WEEK_WINDOWS[index].weekId;
      copy = prizeDefault(index + 1, WEEK_WINDOWS[index].closesAt);
    }
    return await ctx.db.insert("emailCampaigns", {
      kind: args.kind,
      weekId,
      subject: copy.subject,
      body: copy.body,
      status: "draft",
      updatedAt: Date.now(),
    });
  },
});

export const updateCampaign = mutation({
  args: { id: v.id("emailCampaigns"), subject: v.string(), body: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    const campaign = await editableCampaign(ctx, args.id);
    if (campaign.status !== "draft" && campaign.status !== "approved") {
      throw fail(campaign.status === "scheduled" ? "Cancel the schedule before editing." : "This email has already gone out.");
    }
    const copy = cleanCopy(args.subject, args.body);
    // Any edit means the approved version is no longer what would be sent.
    await ctx.db.patch("emailCampaigns", args.id, {
      ...copy,
      status: "draft",
      testedAt: undefined,
      approvedAt: undefined,
      updatedAt: Date.now(),
    });
    return null;
  },
});

/** Picks which weekly or grand winners to spotlight in a weekly prize email (optional). */
export const updateCampaignWinners = mutation({
  args: {
    id: v.id("emailCampaigns"),
    winnerSubmissionIds: v.array(v.id("submissions")),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    const campaign = await editableCampaign(ctx, args.id);
    if (campaign.kind !== "prize") throw fail("Only weekly prize emails can include winners.");
    if (campaign.status !== "draft" && campaign.status !== "approved") {
      throw fail(campaign.status === "scheduled" ? "Cancel the schedule before editing." : "This email has already gone out.");
    }
    if (args.winnerSubmissionIds.length > 10) throw fail("Pick up to 10 winners.");
    const unique: Array<Id<"submissions">> = [];
    for (const subId of args.winnerSubmissionIds) {
      if (unique.includes(subId)) continue;
      const sub = await ctx.db.get("submissions", subId);
      if (sub === null || (!sub.weeklyWinner && !sub.grandWinner)) {
        throw fail("Only picked winners can be included in the email.");
      }
      unique.push(subId);
    }
    await ctx.db.patch("emailCampaigns", args.id, {
      winnerSubmissionIds: unique.length > 0 ? unique : undefined,
      status: "draft",
      testedAt: undefined,
      approvedAt: undefined,
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const deleteCampaign = mutation({
  args: { id: v.id("emailCampaigns") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    const campaign = await editableCampaign(ctx, args.id);
    if (campaign.status !== "draft" && campaign.status !== "approved") {
      throw fail("Only an unsent, unscheduled email can be deleted.");
    }
    await ctx.db.delete("emailCampaigns", args.id);
    return null;
  },
});

/** Sends the current copy to the signed-in super admin only. */
export const sendTest = mutation({
  args: {
    id: v.optional(v.id("emailCampaigns")),
    mode: v.optional(v.union(v.literal("welcome"), v.literal("backfill"))),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = await requireSuperAdmin(ctx);
    requireKeyIfLive();
    const perks = await approvedPerks(ctx);
    if (args.id === undefined) {
      const settings = await getSettings(ctx);
      if (args.mode === "backfill") {
        if (settings.backfillSentAt !== undefined) throw fail("The one-time backfill email has already been sent.");
        const subject = settings.backfillSubject ?? settings.welcomeSubject;
        const body = settings.backfillBody ?? settings.welcomeBody;
        await deliver(ctx, {
          email,
          kind: "welcome",
          logKind: "test",
          subject: "[Test] " + subject,
          body,
          perks,
        });
        await patchSettings(ctx, { backfillTestedAt: Date.now() });
        return null;
      }
      await deliver(ctx, {
        email,
        kind: "welcome",
        logKind: "test",
        subject: "[Test] " + settings.welcomeSubject,
        body: settings.welcomeBody,
        perks,
      });
      await patchSettings(ctx, { welcomeTestedAt: Date.now() });
      return null;
    }
    const campaign = await editableCampaign(ctx, args.id);
    if (campaign.status !== "draft" && campaign.status !== "approved") {
      throw fail("Tests are for emails that haven't been scheduled or sent.");
    }
    const winners = campaign.kind === "prize"
      ? await resolveCampaignWinners(ctx, campaign.winnerSubmissionIds)
      : [];
    // No campaignId on a test row, or it would block the real send to this address.
    await deliver(ctx, {
      email,
      kind: campaign.kind,
      logKind: "test",
      subject: "[Test] " + campaign.subject,
      body: campaign.body,
      perks,
      winners,
    });
    await ctx.db.patch("emailCampaigns", args.id, { testedAt: Date.now() });
    return null;
  },
});

export const approveCampaign = mutation({
  args: { id: v.id("emailCampaigns") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    const campaign = await editableCampaign(ctx, args.id);
    if (campaign.status !== "draft") throw fail("This email is already approved or sent.");
    if (campaign.testedAt === undefined) throw fail("Send yourself a test first.");
    if (campaign.kind === "perks" && (await approvedPerks(ctx)).length === 0) {
      throw fail("Approve at least one perk before approving the perks email.");
    }
    await ctx.db.patch("emailCampaigns", args.id, { status: "approved", approvedAt: Date.now() });
    return null;
  },
});

async function startSending(ctx: MutationCtx, id: Id<"emailCampaigns">) {
  await ctx.db.patch("emailCampaigns", id, {
    status: "sending",
    scheduledFor: undefined,
    scheduledJobId: undefined,
    sentCount: 0,
    dryRunCount: 0,
  });
  await ctx.scheduler.runAfter(0, internal.email.sendBatch, { id, phase: "accounts", cursor: null });
}

export const sendCampaignNow = mutation({
  args: { id: v.id("emailCampaigns") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    const campaign = await editableCampaign(ctx, args.id);
    if (campaign.status !== "approved") throw fail("Approve this email before sending it.");
    requireKeyIfLive();
    await startSending(ctx, args.id);
    return null;
  },
});

export const scheduleCampaign = mutation({
  args: { id: v.id("emailCampaigns"), sendAt: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    const campaign = await editableCampaign(ctx, args.id);
    if (campaign.status !== "approved") throw fail("Approve this email before scheduling it.");
    const now = Date.now();
    if (args.sendAt < now + 60000) throw fail("Pick a time at least a minute from now.");
    if (args.sendAt > now + MAX_SCHEDULE_AHEAD_MS) throw fail("Pick a time within 60 days.");
    requireKeyIfLive();
    const scheduledJobId = await ctx.scheduler.runAt(args.sendAt, internal.email.startScheduled, {
      id: args.id,
      scheduledFor: args.sendAt,
    });
    await ctx.db.patch("emailCampaigns", args.id, {
      status: "scheduled",
      scheduledFor: args.sendAt,
      scheduledJobId,
    });
    return null;
  },
});

export const cancelSchedule = mutation({
  args: { id: v.id("emailCampaigns") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    const campaign = await editableCampaign(ctx, args.id);
    if (campaign.status !== "scheduled") throw fail("This email isn't scheduled.");
    if (campaign.scheduledJobId !== undefined) await ctx.scheduler.cancel(campaign.scheduledJobId);
    await ctx.db.patch("emailCampaigns", args.id, {
      status: "approved",
      scheduledFor: undefined,
      scheduledJobId: undefined,
    });
    return null;
  },
});

/** Picks a stalled send back up. Already-emailed addresses are skipped by the log check. */
export const resumeCampaign = mutation({
  args: { id: v.id("emailCampaigns") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    const campaign = await editableCampaign(ctx, args.id);
    if (campaign.status !== "sending") throw fail("This email isn't mid-send.");
    requireKeyIfLive();
    await ctx.scheduler.runAfter(0, internal.email.sendBatch, {
      id: args.id,
      phase: "accounts",
      cursor: null,
    });
    return null;
  },
});

export const startScheduled = internalMutation({
  args: { id: v.id("emailCampaigns"), scheduledFor: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const campaign = await ctx.db.get("emailCampaigns", args.id);
    // A cancelled or re-scheduled email must not go out on the old timer.
    if (campaign === null || campaign.status !== "scheduled") return null;
    if (campaign.scheduledFor !== args.scheduledFor) return null;
    await startSending(ctx, args.id);
    return null;
  },
});

/**
 * Walks signed-in accounts, then signups, a page at a time. Each address is emailed at
 * most once per campaign because the log is checked before every send.
 */
export const sendBatch = internalMutation({
  args: {
    id: v.id("emailCampaigns"),
    phase: v.union(v.literal("accounts"), v.literal("signups")),
    cursor: v.union(v.string(), v.null()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const campaign = await ctx.db.get("emailCampaigns", args.id);
    if (campaign === null || campaign.status !== "sending") return null;
    const live = isLive();
    const perks = campaign.kind === "perks" ? await approvedPerks(ctx) : [];
    const winners = campaign.kind === "prize"
      ? await resolveCampaignWinners(ctx, campaign.winnerSubmissionIds)
      : [];
    const options = { numItems: BATCH, cursor: args.cursor };

    let emails: Array<string>;
    let isDone: boolean;
    let continueCursor: string;
    if (args.phase === "accounts") {
      const page = await ctx.db.query("userContacts").paginate(options);
      // Only addresses the sign-in provider verified, so nobody gets mail meant for
      // someone who typed their address into a GitHub profile.
      emails = page.page.filter((c) => c.emailVerified).map((c) => c.email.toLowerCase());
      ({ isDone, continueCursor } = page);
    } else {
      const page = await ctx.db.query("signups").paginate(options);
      const fresh: Array<string> = [];
      for (const signup of page.page) {
        if (!signup.notifyUpdates) continue;
        const account = await ctx.db
          .query("userContacts")
          .withIndex("by_email", (q) => q.eq("email", signup.email))
          .first();
        // Counted in the accounts phase already.
        if (account?.emailVerified) continue;
        fresh.push(signup.email.toLowerCase());
      }
      emails = fresh;
      ({ isDone, continueCursor } = page);
    }

    let count = 0;
    const seen = new Set<string>();
    for (const email of emails) {
      if (seen.has(email)) continue;
      seen.add(email);
      if (await isSuppressed(ctx, email)) continue;
      if (live) {
        const sent = await ctx.db
          .query("emailLog")
          .withIndex("by_campaignId_and_email", (q) => q.eq("campaignId", args.id).eq("email", email))
          .first();
        if (sent !== null) continue;
        await deliver(ctx, {
          email,
          kind: campaign.kind,
          logKind: campaign.kind,
          campaignId: args.id,
          subject: campaign.subject,
          body: campaign.body,
          perks,
          winners,
        });
      }
      count += 1;
    }

    const sentCount = (campaign.sentCount ?? 0) + (live ? count : 0);
    const dryRunCount = (campaign.dryRunCount ?? 0) + (live ? 0 : count);
    const next = !isDone
      ? { phase: args.phase, cursor: continueCursor }
      : args.phase === "accounts"
        ? { phase: "signups" as const, cursor: null }
        : null;

    if (next !== null) {
      await ctx.db.patch("emailCampaigns", args.id, { sentCount, dryRunCount });
      await ctx.scheduler.runAfter(0, internal.email.sendBatch, { id: args.id, ...next });
      return null;
    }
    // A dry run hands the email back approved, so the real send is still one click away.
    await ctx.db.patch(
      "emailCampaigns",
      args.id,
      live
        ? { status: "sent", sentAt: Date.now(), sentCount }
        : { status: "approved", dryRunAt: Date.now(), dryRunCount },
    );
    return null;
  },
});

// ---------------------------------------------------------------------------
// Delivery events and unsubscribes
// ---------------------------------------------------------------------------

async function suppress(ctx: MutationCtx, email: string, reason: Doc<"unsubscribes">["reason"]) {
  if (await isSuppressed(ctx, email)) return;
  await ctx.db.insert("unsubscribes", { email, reason, createdAt: Date.now() });
}

/** Resend webhook events, already verified and matched to one of our emails by the component. */
export const onEmailEvent = internalMutation({
  args: vOnEmailEventArgs,
  returns: v.null(),
  handler: async (ctx, args) => {
    const log = await ctx.db
      .query("emailLog")
      .withIndex("by_resendId", (q) => q.eq("resendId", args.id))
      .first();
    if (log === null) return null;
    const { event } = args;
    const now = Date.now();
    if (event.type === "email.bounced") {
      await ctx.db.patch("emailLog", log._id, {
        status: "bounced",
        error: event.data.bounce.message.slice(0, 300),
        updatedAt: now,
      });
      // A temporary bounce (full inbox) shouldn't cost someone every later email.
      if (event.data.bounce.type !== "Transient") await suppress(ctx, log.email, "bounce");
    } else if (event.type === "email.complained") {
      await ctx.db.patch("emailLog", log._id, { status: "complained", updatedAt: now });
      await suppress(ctx, log.email, "complaint");
    } else if (event.type === "email.failed") {
      await ctx.db.patch("emailLog", log._id, { status: "failed", updatedAt: now });
    } else if (event.type === "email.delivered" && (log.status === "queued" || log.status === "sent")) {
      await ctx.db.patch("emailLog", log._id, { status: "delivered", updatedAt: now });
    } else if (event.type === "email.sent" && log.status === "queued") {
      await ctx.db.patch("emailLog", log._id, { status: "sent", updatedAt: now });
    }
    return null;
  },
});

function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 1)}***@${domain ?? ""}`;
}

/** What the unsubscribe page shows. The token stands in for the address in the link. */
export const unsubscribeTarget = internalQuery({
  args: { token: v.string() },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, args) => {
    const log = await ctx.db
      .query("emailLog")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();
    return log === null ? null : maskEmail(log.email);
  },
});

export const unsubscribe = internalMutation({
  args: { token: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const log = await ctx.db
      .query("emailLog")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();
    if (log === null) return false;
    await suppress(ctx, log.email, "link");
    return true;
  },
});

// ---------------------------------------------------------------------------
// Admin reads
// ---------------------------------------------------------------------------

const vNullableNumber = v.union(v.number(), v.null());

/** Everything the Admin > Email tab shows, in one subscription. */
export const state = query({
  args: {},
  returns: v.object({
    live: v.boolean(),
    hasApiKey: v.boolean(),
    hasWebhookSecret: v.boolean(),
    from: v.string(),
    replyTo: v.union(v.string(), v.null()),
    welcome: v.object({
      subject: v.string(),
      body: v.string(),
      autoSend: v.boolean(),
      testedAt: vNullableNumber,
      approvedAt: vNullableNumber,
      queued: v.number(),
      sentCount: v.number(),
      queue: v.array(
        v.object({
          email: v.string(),
          name: v.string(),
          source: v.union(v.literal("account"), v.literal("signup")),
          createdAt: v.number(),
        }),
      ),
      recentSent: v.array(
        v.object({
          email: v.string(),
          sentAt: v.number(),
        }),
      ),
    }),
    backfill: v.object({
      subject: v.string(),
      body: v.string(),
      testedAt: vNullableNumber,
      approvedAt: vNullableNumber,
      sentAt: vNullableNumber,
      sentCount: vNullableNumber,
      archived: v.boolean(),
      eligibleCount: v.number(),
    }),
    campaigns: v.array(
      v.object({
        id: v.id("emailCampaigns"),
        kind: v.union(v.literal("perks"), v.literal("prize")),
        weekId: v.union(v.string(), v.null()),
        winnerSubmissionIds: v.array(v.id("submissions")),
        subject: v.string(),
        body: v.string(),
        status: v.union(
          v.literal("draft"),
          v.literal("approved"),
          v.literal("scheduled"),
          v.literal("sending"),
          v.literal("sent"),
        ),
        testedAt: vNullableNumber,
        scheduledFor: vNullableNumber,
        sentAt: vNullableNumber,
        sentCount: vNullableNumber,
        dryRunAt: vNullableNumber,
        dryRunCount: vNullableNumber,
        updatedAt: v.number(),
      }),
    ),
    availableWinners: v.array(
      v.object({
        id: v.id("submissions"),
        weekId: v.string(),
        label: v.string(),
        title: v.string(),
        builder: v.string(),
        status: v.union(v.literal("pending"), v.literal("approved"), v.literal("rejected")),
      }),
    ),
    recent: v.array(
      v.object({
        email: v.string(),
        kind: v.string(),
        status: v.string(),
        error: v.union(v.string(), v.null()),
        createdAt: v.number(),
      }),
    ),
    problems: v.array(
      v.object({
        email: v.string(),
        status: v.string(),
        error: v.union(v.string(), v.null()),
        updatedAt: v.number(),
      }),
    ),
    unsubscribed: v.number(),
  }),
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    const settings = await getSettings(ctx);
    const [queue, sentRows, skippedRows, contacts, unsubscribed] = await Promise.all([
      ctx.db
        .query("welcomeQueue")
        .withIndex("by_status", (q) => q.eq("status", "queued"))
        .take(500),
      ctx.db
        .query("welcomeQueue")
        .withIndex("by_status", (q) => q.eq("status", "sent"))
        .take(ESTIMATE_CAP),
      ctx.db
        .query("welcomeQueue")
        .withIndex("by_status", (q) => q.eq("status", "skipped"))
        .take(ESTIMATE_CAP),
      ctx.db.query("userContacts").take(ESTIMATE_CAP),
      ctx.db.query("unsubscribes").take(1000),
    ]);
    const trackedWelcome = new Set<string>();
    for (const row of [...queue, ...sentRows, ...skippedRows]) trackedWelcome.add(row.email.toLowerCase());
    const blocked = new Set(unsubscribed.map((row) => row.email.toLowerCase()));
    const backfillEmails = new Set<string>();
    for (const contact of contacts) {
      if (!contact.emailVerified) continue;
      const email = contact.email.trim().toLowerCase();
      if (!email || trackedWelcome.has(email) || blocked.has(email)) continue;
      backfillEmails.add(email);
    }
    const recentSent = [...sentRows]
      .sort((a, b) => (b.sentAt ?? b.createdAt) - (a.sentAt ?? a.createdAt))
      .slice(0, 20)
      .map((row) => ({ email: row.email, sentAt: row.sentAt ?? row.createdAt }));
    const campaigns = await ctx.db.query("emailCampaigns").order("desc").take(50);
    const recent = await ctx.db.query("emailLog").order("desc").take(20);
    const problems = (
      await Promise.all(
        (["bounced", "complained", "failed"] as const).map((status) =>
          ctx.db
            .query("emailLog")
            .withIndex("by_status", (q) => q.eq("status", status))
            .order("desc")
            .take(50),
        ),
      )
    ).flat();
    const availableWinners = await listPickedWinners(ctx);
    return {
      live: isLive(),
      hasApiKey: !!env.RESEND_API_KEY,
      hasWebhookSecret: !!env.RESEND_WEBHOOK_SECRET,
      from: FROM,
      replyTo: env.EMAIL_REPLY_TO ?? null,
      welcome: {
        subject: settings.welcomeSubject,
        body: settings.welcomeBody,
        autoSend: settings.welcomeAutoSend,
        testedAt: settings.welcomeTestedAt ?? null,
        approvedAt: settings.welcomeApprovedAt ?? null,
        queued: queue.length,
        sentCount: sentRows.length,
        queue: queue.slice(0, 50).map(({ email, name, source, createdAt }) => ({
          email, name, source, createdAt,
        })),
        recentSent,
      },
      backfill: {
        subject: settings.backfillSubject ?? settings.welcomeSubject,
        body: settings.backfillBody ?? settings.welcomeBody,
        testedAt: settings.backfillTestedAt ?? null,
        approvedAt: settings.backfillApprovedAt ?? null,
        sentAt: settings.backfillSentAt ?? null,
        sentCount: settings.backfillSentCount ?? null,
        archived: settings.backfillArchived ?? false,
        eligibleCount: backfillEmails.size,
      },
      campaigns: campaigns.map((c) => ({
        id: c._id,
        kind: c.kind,
        weekId: c.weekId ?? null,
        winnerSubmissionIds: c.winnerSubmissionIds ?? [],
        subject: c.subject,
        body: c.body,
        status: c.status,
        testedAt: c.testedAt ?? null,
        scheduledFor: c.scheduledFor ?? null,
        sentAt: c.sentAt ?? null,
        sentCount: c.sentCount ?? null,
        dryRunAt: c.dryRunAt ?? null,
        dryRunCount: c.dryRunCount ?? null,
        updatedAt: c.updatedAt,
      })),
      recent: recent.map((row) => ({
        email: row.email,
        kind: row.kind,
        status: row.status,
        error: row.error ?? null,
        createdAt: row.createdAt,
      })),
      problems: problems.map((row) => ({
        email: row.email,
        status: row.status,
        error: row.error ?? null,
        updatedAt: row.updatedAt,
      })),
      availableWinners,
      unsubscribed: unsubscribed.length,
    };
  },
});

/** How many people a campaign would reach right now, deduped across both lists. */
export const recipientEstimate = query({
  args: {},
  returns: v.object({ count: v.number(), capped: v.boolean() }),
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    const [contacts, signups, suppressed] = await Promise.all([
      ctx.db.query("userContacts").take(ESTIMATE_CAP),
      ctx.db.query("signups").take(ESTIMATE_CAP),
      ctx.db.query("unsubscribes").take(ESTIMATE_CAP),
    ]);
    const blocked = new Set(suppressed.map((row) => row.email));
    const emails = new Set<string>();
    for (const contact of contacts) if (contact.emailVerified) emails.add(contact.email.toLowerCase());
    for (const signup of signups) if (signup.notifyUpdates) emails.add(signup.email.toLowerCase());
    for (const email of blocked) emails.delete(email);
    return {
      count: emails.size,
      capped: contacts.length === ESTIMATE_CAP || signups.length === ESTIMATE_CAP,
    };
  },
});

/** The exact HTML a recipient would get, for the preview pane. */
export const preview = query({
  args: {
    id: v.optional(v.id("emailCampaigns")),
    mode: v.optional(v.union(v.literal("welcome"), v.literal("backfill"))),
  },
  returns: v.union(v.null(), v.object({ subject: v.string(), html: v.string(), text: v.string() })),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    const perks = await approvedPerks(ctx);
    if (args.id === undefined) {
      const settings = await getSettings(ctx);
      const subject = args.mode === "backfill"
        ? (settings.backfillSubject ?? settings.welcomeSubject)
        : settings.welcomeSubject;
      const body = args.mode === "backfill"
        ? (settings.backfillBody ?? settings.welcomeBody)
        : settings.welcomeBody;
      return {
        subject,
        ...render("welcome", subject, body, perks, "preview"),
      };
    }
    const campaign = await ctx.db.get("emailCampaigns", args.id);
    if (campaign === null) return null;
    const winners = campaign.kind === "prize"
      ? await resolveCampaignWinners(ctx, campaign.winnerSubmissionIds)
      : [];
    return {
      subject: campaign.subject,
      ...render(campaign.kind, campaign.subject, campaign.body, perks, "preview", winners),
    };
  },
});

// ---------------------------------------------------------------------------
// Direct winner notification email (Admin > Winners)
// ---------------------------------------------------------------------------

/** Renders a live HTML preview for a custom direct winner email. */
export const previewWinnerEmail = query({
  args: { subject: v.string(), body: v.string() },
  returns: v.object({ subject: v.string(), html: v.string(), text: v.string() }),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    const subject = args.subject.trim() || "Build Break Winner";
    const body = args.body.trim() || "Enter your message above.";
    return {
      subject,
      ...render("winner", subject, body, [], "preview"),
    };
  },
});

/** Sends a test copy of a direct winner email to the signed-in super admin only. */
export const sendWinnerEmailTest = mutation({
  args: { subject: v.string(), body: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = await requireSuperAdmin(ctx);
    requireKeyIfLive();
    const copy = cleanCopy(args.subject, args.body);
    await deliver(ctx, {
      email,
      kind: "winner",
      logKind: "test",
      subject: "[Test] " + copy.subject,
      body: copy.body,
      perks: [],
    });
    return null;
  },
});

/**
 * Sends a customized notification email directly to a picked winner (and optionally their
 * teammate) via Resend. Marks winnerFulfillment.winnerNotifiedAt when live.
 */
export const sendWinnerEmail = mutation({
  args: {
    submissionId: v.id("submissions"),
    subject: v.string(),
    body: v.string(),
    includeTeammate: v.boolean(),
  },
  returns: v.object({
    recipients: v.array(v.string()),
    dryRun: v.boolean(),
  }),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    requireKeyIfLive();
    const copy = cleanCopy(args.subject, args.body);
    const sub = await ctx.db.get("submissions", args.submissionId);
    if (sub === null) throw fail("That submission no longer exists.");
    if (!sub.weeklyWinner && !sub.grandWinner) {
      throw fail("Pick this submission as a winner before sending a winner email.");
    }

    const recipients: Array<string> = [];
    const seen = new Set<string>();
    const contact = await ctx.db
      .query("userContacts")
      .withIndex("by_userId", (q) => q.eq("userId", sub.userId))
      .first();
    if (contact?.email) {
      const addr = contact.email.trim().toLowerCase();
      if (addr && !seen.has(addr)) {
        seen.add(addr);
        recipients.push(addr);
      }
    }
    if (args.includeTeammate && sub.teammateEmail) {
      const mate = sub.teammateEmail.trim().toLowerCase();
      if (mate && !seen.has(mate)) {
        seen.add(mate);
        recipients.push(mate);
      }
    }
    if (recipients.length === 0) {
      throw fail("No email address is on file for this winner.");
    }

    for (const email of recipients) {
      await deliver(ctx, {
        email,
        kind: "winner",
        logKind: "winner",
        subject: copy.subject,
        body: copy.body,
        perks: [],
      });
    }

    const live = isLive();
    if (live) {
      const now = Date.now();
      const existing = await ctx.db
        .query("winnerFulfillment")
        .withIndex("by_submissionId", (q) => q.eq("submissionId", args.submissionId))
        .first();
      if (existing !== null) {
        await ctx.db.patch("winnerFulfillment", existing._id, {
          winnerNotifiedAt: now,
          updatedAt: now,
        });
      } else {
        await ctx.db.insert("winnerFulfillment", {
          submissionId: args.submissionId,
          winnerNotifiedAt: now,
          updatedAt: now,
        });
      }
    }

    return { recipients, dryRun: !live };
  },
});
