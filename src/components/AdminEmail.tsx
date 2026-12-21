import { type ReactNode, useState } from "react";
import { Check } from "lucide-react";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { LoadingLine, weekLabel } from "./GalleryPages";
import { SCHEDULE_WEEKS } from "../data/schedule";
import {
  emailApproveBackfillRef,
  emailApproveCampaignRef,
  emailApproveWelcomeRef,
  emailArchiveBackfillRef,
  emailCancelScheduleRef,
  emailCreateCampaignRef,
  emailDeleteCampaignRef,
  emailPreviewRef,
  emailRecipientEstimateRef,
  emailResumeCampaignRef,
  emailScheduleCampaignRef,
  emailSendBackfillNowRef,
  emailSendCampaignNowRef,
  emailSendQueuedWelcomesRef,
  emailSendTestRef,
  emailSetWelcomeAutoSendRef,
  emailStateRef,
  emailUpdateBackfillRef,
  emailUpdateCampaignRef,
  emailUpdateCampaignWinnersRef,
  emailUpdateWelcomeRef,
  perksListRef,
  perksRemoveRef,
  perksSaveRef,
  perksSetApprovedRef,
  type AdminPerk,
  type EmailCampaign,
  type EmailState,
  type EmailWinnerOption,
  type PerkInput,
} from "../lib/convexApi";

function formatDate(ms: number, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(ms));
}

function people(count: number): string {
  return `${count} ${count === 1 ? "person" : "people"}`;
}

/** Runs a mutation and keeps the server's own message, which says what to do next. */
function useRun() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setError(null);
    setBusy(true);
    try {
      await action();
      return true;
    } catch (cause) {
      console.error("Email admin action failed:", cause);
      setError(cause instanceof ConvexError ? String(cause.data) : "That didn't go through. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { run, error, busy };
}

function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="email-section" aria-label={title}>
      <h2 className="email-heading">{title}</h2>
      {note ? <p className="auth-muted">{note}</p> : null}
      {children}
    </section>
  );
}

/** Super admin only: perks, the three emails, and what happened to each send. */
export function AdminEmail() {
  const state = useQuery(emailStateRef, {});
  const estimate = useQuery(emailRecipientEstimateRef, {});
  if (state === undefined) return <LoadingLine />;
  const reach = estimate ? (estimate.capped ? `${estimate.count}+ people` : people(estimate.count)) : "…";

  return (
    <>
      <div className={"email-banner" + (state.live ? " email-banner-live" : "")} role="status">
        <strong>{state.live ? "Live: emails go to real inboxes." : "Dry run: nothing is sent."}</strong>
        <span>
          {state.live
            ? `From ${state.from}${state.replyTo ? `, replies to ${state.replyTo}` : ""}.`
            : "Tests and sends are counted and logged only. Set EMAIL_SENDING to live on this deployment to send for real."}
          {state.hasApiKey ? "" : " RESEND_API_KEY is not set."}
          {state.hasWebhookSecret ? "" : " RESEND_WEBHOOK_SECRET is not set."}
        </span>
      </div>

      <Section
        title="Participant perks"
        note="Approved perks appear in the perks email, the welcome email and on every signed-in profile. Saving or approving a perk sends both emails back to needing a test."
      >
        <PerksEditor />
      </Section>

      <Section
        title="Emails"
        note={`Each email goes: send test, approve, then send now or pick a day and time. Right now a send reaches ${reach}.`}
      >
        <Campaigns state={state} reach={reach} />
      </Section>

      <Section
        title="Welcome email"
        note="Only for people who join from now on. Nobody who was already signed up gets it."
      >
        <Welcome state={state} />
      </Section>

      {!state.backfill.archived ? (
        <Section
          title="Welcome backfill email"
          note="One-time email for earlier accounts that have not received the welcome email yet. Pre-filled from your welcome email so you can customize it without touching auto-send."
        >
          <WelcomeBackfill state={state} />
        </Section>
      ) : null}

      <Section title="Delivery">
        <Delivery state={state} />
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------
// Perks
// ---------------------------------------------------------------------------

const EMPTY_PERK: PerkInput = { partner: "", offer: "", howToClaim: "", claimUrl: null, code: null };

function PerksEditor() {
  const perks = useQuery(perksListRef, {});
  const setApproved = useMutation(perksSetApprovedRef);
  const remove = useMutation(perksRemoveRef);
  const { run, error, busy } = useRun();
  const [editing, setEditing] = useState<PerkInput | null>(null);

  if (perks === undefined) return <LoadingLine />;

  return (
    <>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {perks.length === 0 && editing === null ? (
        <p className="sub-empty">No perks yet. Add the first one.</p>
      ) : null}
      <ul className="admin-list">
        {perks.map((perk) =>
          editing?.id === perk.id ? (
            <li key={perk.id} className="admin-row">
              <PerkForm initial={editing} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <PerkRow
              key={perk.id}
              perk={perk}
              busy={busy}
              onEdit={() => setEditing(perk)}
              onApprove={() => void run(() => setApproved({ id: perk.id, approved: !perk.approved }))}
              onRemove={() => void run(() => remove({ id: perk.id }))}
            />
          ),
        )}
        {editing !== null && editing.id === undefined ? (
          <li className="admin-row">
            <PerkForm initial={editing} onDone={() => setEditing(null)} />
          </li>
        ) : null}
      </ul>
      {editing === null ? (
        <div className="admin-actions">
          <button type="button" className="auth-button" onClick={() => setEditing(EMPTY_PERK)}>
            Add a perk
          </button>
        </div>
      ) : null}
    </>
  );
}

function PerkRow({ perk, busy, onEdit, onApprove, onRemove }: {
  perk: AdminPerk;
  busy: boolean;
  onEdit: () => void;
  onApprove: () => void;
  onRemove: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="admin-row">
      <div className="admin-row-main">
        <p className="admin-row-title">
          {perk.partner}
          <span className={"status-chip " + (perk.approved ? "status-approved" : "status-pending")}>
            {perk.approved ? "approved" : "not approved"}
          </span>
        </p>
        <p className="gallery-card-summary">{perk.offer}</p>
        <p className="auth-muted">{perk.howToClaim}</p>
        <p className="auth-muted">
          {perk.code ? <>Code <code className="email-code">{perk.code}</code></> : "No code"}
          {perk.claimUrl ? <> · <a href={perk.claimUrl} target="_blank" rel="noreferrer">{perk.claimUrl}</a></> : null}
        </p>
        <div className="admin-actions">
          <button type="button" className="auth-button" disabled={busy} onClick={onApprove}>
            {perk.approved ? "Unapprove" : "Approve"}
          </button>
          <button type="button" className="auth-button" onClick={onEdit}>Edit</button>
          {confirming ? (
            <>
              <button type="button" className="auth-button" disabled={busy} onClick={onRemove}>
                Yes, remove {perk.partner}
              </button>
              <button type="button" className="auth-button" onClick={() => setConfirming(false)}>Keep</button>
            </>
          ) : (
            <button type="button" className="auth-button" onClick={() => setConfirming(true)}>Remove</button>
          )}
        </div>
      </div>
    </li>
  );
}

function PerkForm({ initial, onDone }: { initial: PerkInput; onDone: () => void }) {
  const save = useMutation(perksSaveRef);
  const { run, error, busy } = useRun();
  const [perk, setPerk] = useState(initial);
  const set = (field: keyof PerkInput) => (event: { target: { value: string } }) =>
    setPerk((current) => ({ ...current, [field]: event.target.value }));

  return (
    <form
      className="admin-row-main email-form"
      onSubmit={(event) => {
        event.preventDefault();
        // Send only the fields perks:save validates; editing a row starts from AdminPerk,
        // which also carries approved and updatedAt.
        void run(() =>
          save({
            ...(perk.id ? { id: perk.id } : {}),
            partner: perk.partner,
            offer: perk.offer,
            howToClaim: perk.howToClaim,
            claimUrl: perk.claimUrl || null,
            code: perk.code || null,
          }),
        ).then((ok) => { if (ok) onDone(); });
      }}
    >
      <label className="field-group">
        <span className="field-label">Partner</span>
        <input className="field-input" required maxLength={60} value={perk.partner} onChange={set("partner")} />
      </label>
      <label className="field-group">
        <span className="field-label">Offer, as participants will read it</span>
        <input className="field-input" required maxLength={160} value={perk.offer} onChange={set("offer")} />
      </label>
      <label className="field-group">
        <span className="field-label">How to claim</span>
        <textarea
          className="field-input field-textarea"
          rows={3}
          required
          maxLength={600}
          value={perk.howToClaim}
          onChange={set("howToClaim")}
        />
      </label>
      <label className="field-group">
        <span className="field-label">Code · optional · stored in Convex only, never in git</span>
        <input
          className="field-input"
          autoComplete="off"
          spellCheck={false}
          maxLength={100}
          value={perk.code ?? ""}
          onChange={set("code")}
        />
      </label>
      <label className="field-group">
        <span className="field-label">Claim link · optional · https://</span>
        <input
          className="field-input"
          type="url"
          maxLength={300}
          value={perk.claimUrl ?? ""}
          onChange={set("claimUrl")}
        />
      </label>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="admin-actions">
        <button type="submit" className="auth-button auth-button-primary" disabled={busy}>
          {busy ? "Saving…" : "Save perk"}
        </button>
        <button type="button" className="auth-button" disabled={busy} onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Shared copy editor and preview
// ---------------------------------------------------------------------------

function CopyEditor({ subject, body, locked, onSave }: {
  subject: string;
  body: string;
  locked: boolean;
  onSave: (subject: string, body: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState({ subject, body });
  const dirty = draft.subject !== subject || draft.body !== body;

  return (
    <>
      <label className="field-group">
        <span className="field-label">Subject</span>
        <input
          className="field-input"
          maxLength={150}
          disabled={locked}
          value={draft.subject}
          onChange={(event) => setDraft({ ...draft, subject: event.target.value })}
        />
      </label>
      <label className="field-group">
        <span className="field-label">
          Message · blank line for a new paragraph, "- " for a list, **bold**, links as https://
        </span>
        <textarea
          className="field-input field-textarea"
          rows={7}
          maxLength={5000}
          disabled={locked}
          value={draft.body}
          onChange={(event) => setDraft({ ...draft, body: event.target.value })}
        />
      </label>
      {dirty ? (
        <div className="admin-actions">
          <button
            type="button"
            className="auth-button auth-button-primary"
            onClick={() => void onSave(draft.subject, draft.body)}
          >
            Save changes
          </button>
          <button type="button" className="auth-button" onClick={() => setDraft({ subject, body })}>
            Discard
          </button>
          <span className="auth-muted">Saving resets the test and approval.</span>
        </div>
      ) : null}
    </>
  );
}

function Preview({ id, mode }: { id?: string; mode?: "welcome" | "backfill" }) {
  const preview = useQuery(emailPreviewRef, id ? { id } : mode ? { mode } : {});
  if (preview === undefined) return <LoadingLine />;
  if (preview === null) return null;
  // sandbox="" blocks scripts and navigation, so the preview can only be looked at.
  return <iframe className="email-preview" title={"Preview: " + preview.subject} sandbox="" srcDoc={preview.html} />;
}

function Steps({ tested, approved }: { tested: boolean; approved: boolean }) {
  return (
    <p className="auth-muted email-steps">
      <span className={tested ? "status-approved" : ""}>{tested ? "✓" : "1"} Test sent</span>
      <span className={approved ? "status-approved" : ""}>{approved ? "✓" : "2"} Approved</span>
    </p>
  );
}

// ---------------------------------------------------------------------------
// Campaigns
// ---------------------------------------------------------------------------

function Campaigns({ state, reach }: { state: EmailState; reach: string }) {
  const create = useMutation(emailCreateCampaignRef);
  const { run, error, busy } = useRun();
  const [weekId, setWeekId] = useState(SCHEDULE_WEEKS[1]?.id ?? SCHEDULE_WEEKS[0].id);

  return (
    <>
      <div className="admin-actions email-create">
        <button
          type="button"
          className="auth-button"
          disabled={busy}
          onClick={() => void run(() => create({ kind: "perks" }))}
        >
          New perks email
        </button>
        <select
          className="field-input email-select"
          aria-label="Week for the prize email"
          value={weekId}
          onChange={(event) => setWeekId(event.target.value)}
        >
          {SCHEDULE_WEEKS.map((week) => (
            <option key={week.id} value={week.id}>{week.label}</option>
          ))}
        </select>
        <button
          type="button"
          className="auth-button"
          disabled={busy}
          onClick={() => void run(() => create({ kind: "prize", weekId }))}
        >
          New weekly prize email
        </button>
      </div>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {state.campaigns.length === 0 ? (
        <p className="sub-empty">No emails yet. Start with the perks email once the perks above are approved.</p>
      ) : null}
      <ul className="admin-list">
        {state.campaigns.map((campaign) => (
          <CampaignCard
            key={campaign.id + campaign.updatedAt}
            campaign={campaign}
            availableWinners={state.availableWinners}
            reach={reach}
            live={state.live}
          />
        ))}
      </ul>
    </>
  );
}

const CAMPAIGN_CHIP: Record<EmailCampaign["status"], string> = {
  draft: "status-pending",
  approved: "status-approved",
  scheduled: "status-winner",
  sending: "status-winner",
  sent: "status-approved",
};

function CampaignCard({
  campaign,
  availableWinners,
  reach,
  live,
}: {
  campaign: EmailCampaign;
  availableWinners: Array<EmailWinnerOption>;
  reach: string;
  live: boolean;
}) {
  const update = useMutation(emailUpdateCampaignRef);
  const updateWinners = useMutation(emailUpdateCampaignWinnersRef);
  const remove = useMutation(emailDeleteCampaignRef);
  const sendTest = useMutation(emailSendTestRef);
  const approve = useMutation(emailApproveCampaignRef);
  const sendNow = useMutation(emailSendCampaignNowRef);
  const schedule = useMutation(emailScheduleCampaignRef);
  const cancel = useMutation(emailCancelScheduleRef);
  const resume = useMutation(emailResumeCampaignRef);
  const { run, error, busy } = useRun();
  const [showPreview, setShowPreview] = useState(false);
  const [confirm, setConfirm] = useState<"send" | "delete" | null>(null);
  const [when, setWhen] = useState("");

  const { id, status } = campaign;
  const editable = status === "draft" || status === "approved";
  const sendAt = when ? new Date(when).getTime() : NaN;
  const label = campaign.kind === "perks"
    ? "Participant perks"
    : `${campaign.weekId ? weekLabel(campaign.weekId) : "Weekly"} prize`;

  return (
    <li className="admin-row">
      <div className="admin-row-main email-form">
        <p className="admin-row-title">
          {label}
          <span className={"status-chip " + CAMPAIGN_CHIP[status]}>{status}</span>
        </p>
        <CopyEditor
          subject={campaign.subject}
          body={campaign.body}
          locked={!editable}
          onSave={(subject, body) => run(() => update({ id, subject, body }))}
        />
        {campaign.kind === "perks" ? (
          <p className="auth-muted">Every approved perk is added under the message automatically.</p>
        ) : null}
        {campaign.kind === "prize" ? (
          <WinnerPicker
            selectedIds={campaign.winnerSubmissionIds}
            available={availableWinners}
            editable={editable}
            busy={busy}
            onChange={(nextIds) => void run(() => updateWinners({ id, winnerSubmissionIds: nextIds }))}
          />
        ) : null}
        {editable ? <Steps tested={campaign.testedAt !== null} approved={status === "approved"} /> : null}
        {status === "scheduled" && campaign.scheduledFor !== null ? (
          <p className="auth-muted">
            Goes out {formatDate(campaign.scheduledFor)} your time ({formatDate(campaign.scheduledFor, "America/Los_Angeles")} PT).
          </p>
        ) : null}
        {status === "sending" ? (
          <p className="auth-muted">
            Sending… {campaign.sentCount ?? 0} so far. If the count stops moving, resume. Nobody is emailed twice.
          </p>
        ) : null}
        {status === "sent" && campaign.sentAt !== null ? (
          <p className="auth-muted">Sent to {people(campaign.sentCount ?? 0)} on {formatDate(campaign.sentAt)}.</p>
        ) : null}
        {campaign.dryRunAt !== null && status !== "sent" ? (
          <p className="auth-muted">
            Dry run {formatDate(campaign.dryRunAt)}: would have sent to {people(campaign.dryRunCount ?? 0)}. No email left the app.
          </p>
        ) : null}
        {error ? <p className="form-error" role="alert">{error}</p> : null}

        <div className="admin-actions">
          <button type="button" className="auth-button" onClick={() => setShowPreview(!showPreview)}>
            {showPreview ? "Hide preview" : "Preview"}
          </button>
          {editable ? (
            <button type="button" className="auth-button" disabled={busy} onClick={() => void run(() => sendTest({ id }))}>
              {campaign.testedAt === null ? "Send test to me" : "Send test again"}
            </button>
          ) : null}
          {status === "draft" ? (
            <button
              type="button"
              className="auth-button auth-button-primary"
              disabled={busy || campaign.testedAt === null}
              onClick={() => void run(() => approve({ id }))}
            >
              Approve
            </button>
          ) : null}
          {status === "approved" && confirm !== "send" ? (
            <button type="button" className="auth-button auth-button-primary" onClick={() => setConfirm("send")}>
              Send now
            </button>
          ) : null}
          {status === "scheduled" ? (
            <button type="button" className="auth-button" disabled={busy} onClick={() => void run(() => cancel({ id }))}>
              Cancel schedule
            </button>
          ) : null}
          {status === "sending" ? (
            <button type="button" className="auth-button" disabled={busy} onClick={() => void run(() => resume({ id }))}>
              Resume send
            </button>
          ) : null}
          {editable && confirm !== "delete" ? (
            <button type="button" className="auth-button" onClick={() => setConfirm("delete")}>Delete</button>
          ) : null}
        </div>

        {confirm === "send" && status === "approved" ? (
          <div className="admin-actions email-confirm" role="group" aria-label="Confirm send">
            <span className="auth-muted">
              {live ? `Send "${campaign.subject}" to ${reach} now? This can't be undone.` : `Dry run: count the ${reach} this would reach. Nothing is sent.`}
            </span>
            <button
              type="button"
              className="auth-button auth-button-primary"
              disabled={busy}
              onClick={() => void run(() => sendNow({ id })).then(() => setConfirm(null))}
            >
              {live ? `Yes, send to ${reach}` : "Run dry run"}
            </button>
            <button type="button" className="auth-button" onClick={() => setConfirm(null)}>Not yet</button>
          </div>
        ) : null}
        {confirm === "delete" ? (
          <div className="admin-actions email-confirm" role="group" aria-label="Confirm delete">
            <button type="button" className="auth-button" disabled={busy} onClick={() => void run(() => remove({ id }))}>
              Yes, delete this email
            </button>
            <button type="button" className="auth-button" onClick={() => setConfirm(null)}>Keep</button>
          </div>
        ) : null}

        {status === "approved" ? (
          <div className="admin-actions email-schedule">
            <label className="field-group">
              <span className="field-label">Or pick a day and time, in your local time</span>
              <input
                className="field-input"
                type="datetime-local"
                value={when}
                onChange={(event) => setWhen(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="auth-button"
              disabled={busy || Number.isNaN(sendAt)}
              onClick={() => void run(() => schedule({ id, sendAt }))}
            >
              Schedule
            </button>
            {Number.isNaN(sendAt) ? null : (
              <span className="auth-muted">{formatDate(sendAt, "America/Los_Angeles")} PT</span>
            )}
          </div>
        ) : null}

        {showPreview ? <Preview id={id} /> : null}
      </div>
    </li>
  );
}

function WinnerPicker({
  selectedIds,
  available,
  editable,
  busy,
  onChange,
}: {
  selectedIds: Array<string>;
  available: Array<EmailWinnerOption>;
  editable: boolean;
  busy: boolean;
  onChange: (nextIds: Array<string>) => void;
}) {
  if (!editable) {
    if (selectedIds.length === 0) return null;
    const labels = selectedIds
      .map((id) => available.find((w) => w.id === id))
      .filter((w): w is EmailWinnerOption => w !== undefined)
      .map((w) => `${w.label}: ${w.title}`);
    if (labels.length === 0) return null;
    return <p className="auth-muted">Included winners: {labels.join(" · ")}</p>;
  }

  if (available.length === 0) {
    return (
      <p className="auth-muted">
        Optional winner links: no winners picked yet. Pick a winner in Admin &gt; Submissions to include them here.
      </p>
    );
  }

  function toggle(winnerId: string) {
    const next = selectedIds.includes(winnerId)
      ? selectedIds.filter((id) => id !== winnerId)
      : [...selectedIds, winnerId];
    onChange(next);
  }

  return (
    <fieldset className="field-group" style={{ border: "none", padding: 0, margin: 0 }}>
      <legend className="field-label">Include winners (optional)</legend>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "4px" }}>
        {available.map((winner) => {
          const checked = selectedIds.includes(winner.id);
          return (
            <label key={winner.id} style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={checked}
                disabled={busy}
                onChange={() => toggle(winner.id)}
              />
              <span>
                <strong>{winner.label}:</strong> {winner.title} <span className="auth-muted">by {winner.builder}</span>
                {winner.status !== "approved" ? (
                  <span className="auth-muted"> (not yet approved in gallery)</span>
                ) : null}
              </span>
            </label>
          );
        })}
      </div>
      <span className="auth-muted">
        Adds each checked winner with links to /gallery?week=…, their live app and GitHub. Changing this resets the test and approval.
      </span>
    </fieldset>
  );
}

// ---------------------------------------------------------------------------
// Welcome email
// ---------------------------------------------------------------------------

function Welcome({ state }: { state: EmailState }) {
  const { welcome } = state;
  const update = useMutation(emailUpdateWelcomeRef);
  const sendTest = useMutation(emailSendTestRef);
  const approve = useMutation(emailApproveWelcomeRef);
  const setAuto = useMutation(emailSetWelcomeAutoSendRef);
  const sendQueued = useMutation(emailSendQueuedWelcomesRef);
  const { run, error, busy } = useRun();
  const [showPreview, setShowPreview] = useState(false);
  const [showSent, setShowSent] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const approved = welcome.approvedAt !== null;
  const queued = welcome.queued === 500 ? "500+ people" : people(welcome.queued);

  return (
    <div className="admin-row">
      <div className="admin-row-main email-form">
        <CopyEditor
          key={welcome.subject + welcome.body}
          subject={welcome.subject}
          body={welcome.body}
          locked={false}
          onSave={(subject, body) => run(() => update({ subject, body }))}
        />
        <p className="auth-muted">Every approved perk is added under the message automatically.</p>
        <Steps tested={welcome.testedAt !== null} approved={approved} />
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="admin-actions">
          <button type="button" className="auth-button" onClick={() => setShowPreview(!showPreview)}>
            {showPreview ? "Hide preview" : "Preview"}
          </button>
          <button type="button" className="auth-button" disabled={busy} onClick={() => void run(() => sendTest({}))}>
            {welcome.testedAt === null ? "Send test to me" : "Send test again"}
          </button>
          {approved ? null : (
            <button
              type="button"
              className="auth-button auth-button-primary"
              disabled={busy || welcome.testedAt === null}
              onClick={() => void run(() => approve({}))}
            >
              Approve
            </button>
          )}
        </div>

        <label className="checkbox-row">
          <input
            className="checkbox-native"
            type="checkbox"
            checked={welcome.autoSend}
            disabled={busy || (!approved && !welcome.autoSend)}
            onChange={(event) => void run(() => setAuto({ on: event.target.checked }))}
          />
          <span className={`checkbox-box ${welcome.autoSend ? "checked" : ""}`} aria-hidden="true">
            {welcome.autoSend ? <Check size={12} strokeWidth={3} /> : null}
          </span>
          <span className="checkbox-text">
            Auto-send to each new person as they join · {welcome.autoSend ? "ON" : "OFF"}
          </span>
        </label>
        <p className="auth-muted">
          {approved
            ? "Auto-send turns itself off if you edit this email or change a perk."
            : "Approve the welcome email to unlock auto-send and the queue."}
        </p>

        <p className="auth-muted">
          Received welcome email: {people(welcome.sentCount)}.{" "}
          {welcome.recentSent.length > 0 ? (
            <button
              type="button"
              className="auth-button"
              style={{ marginLeft: "6px" }}
              onClick={() => setShowSent(!showSent)}
            >
              {showSent ? "Hide sent list" : "Show recent sent"}
            </button>
          ) : null}
        </p>
        {showSent && welcome.recentSent.length > 0 ? (
          <p className="auth-muted email-queue">
            {welcome.recentSent.map((row) => `${row.email} (${formatDate(row.sentAt)})`).join(" · ")}
            {welcome.sentCount > welcome.recentSent.length ? " · …" : ""}
          </p>
        ) : null}

        <p className="auth-muted">
          {welcome.queued === 0
            ? "Nobody is waiting in the welcome queue."
            : `${queued} waiting in the welcome queue.`}
        </p>
        {welcome.queue.length > 0 ? (
          <p className="auth-muted email-queue">
            {welcome.queue.slice(0, 8).map((row) => row.email).join(" · ")}
            {welcome.queued > 8 ? " · …" : ""}
          </p>
        ) : null}
        {welcome.queued > 0 && approved ? (
          <div className="admin-actions email-confirm">
            {confirming ? (
              <>
                <button
                  type="button"
                  className="auth-button auth-button-primary"
                  disabled={busy}
                  onClick={() => void run(() => sendQueued({})).then(() => setConfirming(false))}
                >
                  {state.live ? `Yes, send the welcome email to ${queued}` : "Run dry run"}
                </button>
                <button type="button" className="auth-button" onClick={() => setConfirming(false)}>Not yet</button>
              </>
            ) : (
              <button type="button" className="auth-button" onClick={() => setConfirming(true)}>
                Send welcome email to {queued}
              </button>
            )}
          </div>
        ) : null}

        {showPreview ? <Preview /> : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// One-time welcome backfill email
// ---------------------------------------------------------------------------

function WelcomeBackfill({ state }: { state: EmailState }) {
  const { backfill } = state;
  const update = useMutation(emailUpdateBackfillRef);
  const sendTest = useMutation(emailSendTestRef);
  const approve = useMutation(emailApproveBackfillRef);
  const sendNow = useMutation(emailSendBackfillNowRef);
  const archive = useMutation(emailArchiveBackfillRef);
  const { run, error, busy } = useRun();
  const [showPreview, setShowPreview] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const sent = backfill.sentAt !== null;
  const approved = backfill.approvedAt !== null;
  const target = `${backfill.eligibleCount} earlier ${backfill.eligibleCount === 1 ? "account" : "accounts"}`;

  return (
    <div className="admin-row">
      <div className="admin-row-main email-form">
        <CopyEditor
          key={backfill.subject + backfill.body}
          subject={backfill.subject}
          body={backfill.body}
          locked={sent}
          onSave={(subject, body) => run(() => update({ subject, body }))}
        />
        <p className="auth-muted">Every approved perk is added under the message automatically.</p>
        {!sent ? <Steps tested={backfill.testedAt !== null} approved={approved} /> : null}
        {sent && backfill.sentAt !== null ? (
          <p className="auth-muted">
            Sent to {people(backfill.sentCount ?? 0)} on {formatDate(backfill.sentAt)}. Every recipient is tracked in the welcome log so nobody is emailed twice.
          </p>
        ) : (
          <p className="auth-muted">
            {backfill.eligibleCount === 0
              ? "Every verified account has already received the welcome email."
              : `One-time send to ${target} that have not received the welcome email yet. Queued in batches of 40 and tracked so nobody is emailed twice.`}
          </p>
        )}
        {error ? <p className="form-error" role="alert">{error}</p> : null}

        <div className="admin-actions">
          <button type="button" className="auth-button" onClick={() => setShowPreview(!showPreview)}>
            {showPreview ? "Hide preview" : "Preview"}
          </button>
          {!sent ? (
            <button
              type="button"
              className="auth-button"
              disabled={busy}
              onClick={() => void run(() => sendTest({ mode: "backfill" }))}
            >
              {backfill.testedAt === null ? "Send test to me" : "Send test again"}
            </button>
          ) : null}
          {!sent && !approved ? (
            <button
              type="button"
              className="auth-button auth-button-primary"
              disabled={busy || backfill.testedAt === null}
              onClick={() => void run(() => approve({}))}
            >
              Approve
            </button>
          ) : null}
          {!sent && approved && backfill.eligibleCount > 0 && !confirming ? (
            <button
              type="button"
              className="auth-button auth-button-primary"
              disabled={busy}
              onClick={() => setConfirming(true)}
            >
              Send one-time backfill to {target}
            </button>
          ) : null}
          {sent ? (
            <button
              type="button"
              className="auth-button"
              disabled={busy}
              onClick={() => void run(() => archive({}))}
            >
              Archive
            </button>
          ) : null}
        </div>

        {!sent && approved && confirming ? (
          <div className="admin-actions email-confirm" role="group" aria-label="Confirm backfill send">
            <span className="auth-muted">
              {state.live
                ? `Send "${backfill.subject}" to ${target} now? This can't be undone.`
                : `Dry run: count ${target}. Nothing is sent.`}
            </span>
            <button
              type="button"
              className="auth-button auth-button-primary"
              disabled={busy}
              onClick={() => void run(() => sendNow({})).then(() => setConfirming(false))}
            >
              {state.live ? `Yes, send to ${target}` : "Run dry run"}
            </button>
            <button type="button" className="auth-button" onClick={() => setConfirming(false)}>Not yet</button>
          </div>
        ) : null}

        {showPreview ? <Preview mode="backfill" /> : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Delivery log
// ---------------------------------------------------------------------------

function Delivery({ state }: { state: EmailState }) {
  return (
    <>
      <p className="auth-muted">
        {state.unsubscribed === 0
          ? "Nobody has unsubscribed, bounced or complained."
          : `${people(state.unsubscribed)} will not be emailed again (unsubscribed, bounced or marked as spam).`}
      </p>
      {state.problems.length > 0 ? (
        <ul className="email-log" aria-label="Bounces, complaints and failures">
          {state.problems.map((row, index) => (
            <li key={index}>
              <span className="status-rejected">{row.status}</span> {row.email}
              {row.error ? " · " + row.error : ""} · {formatDate(row.updatedAt)}
            </li>
          ))}
        </ul>
      ) : null}
      {state.recent.length > 0 ? (
        <>
          <p className="field-label">Last {state.recent.length} emails</p>
          <ul className="email-log" aria-label="Recent emails">
            {state.recent.map((row, index) => (
              <li key={index}>
                {row.kind} · {row.status.replace("_", " ")} · {row.email} · {formatDate(row.createdAt)}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="auth-muted">No emails yet.</p>
      )}
    </>
  );
}
