import { type FormEvent, type ReactNode, useState } from "react";
import {
  CalendarClock,
  CircleCheck,
  CircleDashed,
  Gift,
  Inbox,
  type LucideIcon,
  Mail,
  Plus,
  Send,
  UserPlus,
} from "lucide-react";
import { useMutation, useQuery } from "convex/react";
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
  type CampaignStatus,
  type EmailCampaign,
  type EmailState,
  type EmailWinnerOption,
  type PerkInput,
} from "../lib/convexApi";
import {
  Button,
  Checkbox,
  Columns,
  Confirm,
  Detail,
  Empty,
  ErrorText,
  Facts,
  Field,
  formatDate,
  ListGroup,
  ListItem,
  Loading,
  PageBar,
  plural,
  Section,
  Split,
  Status,
  Steps,
  Switch,
  type Tone,
  useDraft,
  useRun,
} from "./AdminUi";
import { weekLabel } from "./GalleryPages";

const people = (count: number) => plural(count, "person", "people");

const CAMPAIGN: Record<CampaignStatus, { label: string; tone: Tone; icon: LucideIcon }> = {
  draft: { label: "Draft", tone: "neutral", icon: CircleDashed },
  approved: { label: "Approved", tone: "ok", icon: CircleCheck },
  scheduled: { label: "Scheduled", tone: "ok", icon: CalendarClock },
  sending: { label: "Sending", tone: "warn", icon: Send },
  sent: { label: "Sent", tone: "neutral", icon: Mail },
};

function campaignLabel(campaign: EmailCampaign): string {
  return campaign.kind === "perks"
    ? "Participant perks"
    : `${campaign.weekId ? weekLabel(campaign.weekId) : "Weekly"} prize`;
}

/** Super admin only: weekly emails, the welcome email, perks and what happened to each send. */
export function AdminEmail({ item, onItem }: { item: string | null; onItem: (id: string | null) => void }) {
  const state = useQuery(emailStateRef, {});
  const estimate = useQuery(emailRecipientEstimateRef, {});
  const perks = useQuery(perksListRef, {});
  if (state === undefined || perks === undefined) return <Loading />;

  const reach = estimate ? (estimate.capped ? `${estimate.count}+ people` : people(estimate.count)) : "every participant";
  const showBackfill = !state.backfill.archived;
  const valid = (id: string) =>
    ["new", "welcome", "log", "perk:new"].includes(id) ||
    (id === "backfill" && showBackfill) ||
    state.campaigns.some((campaign) => campaign.id === id) ||
    perks.some((perk) => "perk:" + perk.id === id);
  const opened = item !== null && valid(item) ? item : null;
  const active = opened ?? state.campaigns.find((campaign) => campaign.status !== "sent")?.id ?? "welcome";
  const back = () => onItem(null);
  const campaign = state.campaigns.find((entry) => entry.id === active);
  const perk = perks.find((entry) => "perk:" + entry.id === active);

  const row = (id: string, Icon: LucideIcon, title: string, meta: string, tone: Tone = "neutral") => (
    <ListItem
      key={id}
      selected={id === active}
      onSelect={() => onItem(id)}
      icon={<Icon aria-hidden="true" className={`adm-tone-${tone}`} />}
      title={title}
      meta={meta}
    />
  );

  return (
    <div className="adm-page adm-page-fill">
      <PageBar
        actions={
          <>
            <Button icon={Gift} onClick={() => onItem("perk:new")}>Add perk</Button>
            <Button variant="primary" icon={Plus} onClick={() => onItem("new")}>New email</Button>
          </>
        }
      >
        <div className="adm-row" role="status">
          <Status tone={state.live ? "ok" : "warn"}>
            <strong>{state.live ? "Live. Emails go to real inboxes." : "Dry run. Nothing is sent."}</strong>
          </Status>
          <span className="adm-muted">
            {state.live
              ? `From ${state.from}${state.replyTo ? `, replies to ${state.replyTo}` : ""}`
              : "Sends are counted and logged only. Set EMAIL_SENDING to live on this deployment to send."}
          </span>
          {state.hasApiKey ? null : <Status tone="warn">RESEND_API_KEY is not set</Status>}
          {state.hasWebhookSecret ? null : <Status tone="warn">RESEND_WEBHOOK_SECRET is not set</Status>}
        </div>
      </PageBar>
      <Split
        label="Emails and perks"
        open={opened !== null}
        list={
          <>
            {(Object.keys(CAMPAIGN) as Array<CampaignStatus>).map((status) => {
              const members = state.campaigns.filter((entry) => entry.status === status);
              const { label, tone, icon } = CAMPAIGN[status];
              return (
                <ListGroup key={status} label={label} icon={icon} tone={tone} count={members.length}>
                  {members.map((entry) => row(entry.id, Mail, campaignLabel(entry), entry.subject))}
                </ListGroup>
              );
            })}
            <ListGroup label="Welcome" icon={UserPlus} count={showBackfill ? 2 : 1}>
              {row("welcome", Mail, "Welcome email", state.welcome.autoSend ? "Auto-send is on" : "Auto-send is off")}
              {showBackfill
                ? row("backfill", Mail, "Welcome backfill", state.backfill.sentAt !== null ? "Sent" : "One-time send")
                : null}
            </ListGroup>
            <ListGroup label="Perks" icon={Gift} count={perks.length}>
              {perks.map((entry) =>
                row(
                  "perk:" + entry.id,
                  entry.approved ? CircleCheck : CircleDashed,
                  entry.partner,
                  entry.approved ? entry.offer : `Not approved. ${entry.offer}`,
                  entry.approved ? "ok" : "neutral",
                ),
              )}
            </ListGroup>
            <ListGroup label="Delivery" icon={Inbox} count={1}>
              {row(
                "log",
                Inbox,
                "Delivery log",
                state.problems.length > 0 ? plural(state.problems.length, "problem") : "No problems",
                state.problems.length > 0 ? "warn" : "neutral",
              )}
            </ListGroup>
          </>
        }
      >
        {campaign ? (
          <CampaignDetail
            key={campaign.id}
            campaign={campaign}
            winners={state.availableWinners}
            reach={reach}
            live={state.live}
            onBack={back}
          />
        ) : perk || active === "perk:new" ? (
          <PerkDetail key={active} perk={perk ?? null} onBack={back} />
        ) : active === "new" ? (
          <NewEmail onBack={back} onCreated={onItem} />
        ) : active === "backfill" ? (
          <BackfillDetail state={state} onBack={back} />
        ) : active === "log" ? (
          <DeliveryDetail state={state} onBack={back} />
        ) : (
          <WelcomeDetail state={state} onBack={back} />
        )}
      </Split>
    </div>
  );
}

function NewEmail({ onBack, onCreated }: { onBack: () => void; onCreated: (id: string) => void }) {
  const create = useMutation(emailCreateCampaignRef);
  const { run, error, busy } = useRun();
  const [weekId, setWeekId] = useState(SCHEDULE_WEEKS[1]?.id ?? SCHEDULE_WEEKS[0].id);
  const make = (args: { kind: "perks" | "prize"; weekId?: string }) =>
    void run(async () => onCreated(await create(args)), { done: "Draft created" });
  return (
    <Detail title="New email" onBack={onBack}>
      <div className="adm-col adm-narrow">
        <p className="adm-secondary">This only makes a draft. You test and approve it before anything can go out.</p>
        <ErrorText>{error}</ErrorText>
        <Section title="Weekly prize">
          <div className="adm-row">
            <select
              className="adm-input adm-select"
              aria-label="Week for the prize email"
              value={weekId}
              onChange={(event) => setWeekId(event.target.value)}
            >
              {SCHEDULE_WEEKS.map((week) => <option key={week.id} value={week.id}>{week.label}</option>)}
            </select>
            <Button variant="primary" disabled={busy} onClick={() => make({ kind: "prize", weekId })}>Create draft</Button>
          </div>
        </Section>
        <Section title="Participant perks">
          <p className="adm-secondary">Lists every approved perk.</p>
          <div className="adm-row">
            <Button disabled={busy} onClick={() => make({ kind: "perks" })}>Create draft</Button>
          </div>
        </Section>
      </div>
    </Detail>
  );
}

// ---------------------------------------------------------------------------
// Shared editor and preview
// ---------------------------------------------------------------------------

type Copy = { subject: string; body: string };

/** The unsaved copy of one email. Tests and sends use the saved copy, so they wait for a save. */
function useCopy(key: string, saved: Copy) {
  const [draft, setDraft] = useDraft<Copy>("email:" + key);
  const copy = draft ?? saved;
  const dirty = copy.subject !== saved.subject || copy.body !== saved.body;
  return { copy, dirty, setDraft };
}

function CopyEditor({ editor, locked, busy, onSave }: {
  editor: ReturnType<typeof useCopy>;
  locked: boolean;
  busy: boolean;
  onSave: (copy: Copy) => Promise<boolean>;
}) {
  const { copy, dirty, setDraft } = editor;
  return (
    <div className="adm-stack">
      <Field label="Subject">
        <input
          className="adm-input"
          maxLength={150}
          readOnly={locked}
          disabled={busy}
          value={copy.subject}
          onChange={(event) => setDraft({ ...copy, subject: event.target.value })}
        />
      </Field>
      <Field label="Message" hint={'Blank line for a new paragraph, "- " for a list, **bold**, links as https://'}>
        <textarea
          className="adm-input"
          rows={10}
          maxLength={5000}
          readOnly={locked}
          disabled={busy}
          value={copy.body}
          onChange={(event) => setDraft({ ...copy, body: event.target.value })}
        />
      </Field>
      {dirty && !locked ? (
        <div className="adm-row">
          <Button
            variant="primary"
            disabled={busy}
            onClick={() => void onSave(copy).then((ok) => { if (ok) setDraft(null); })}
          >
            Save changes
          </Button>
          <Button disabled={busy} onClick={() => setDraft(null)}>Discard</Button>
          <span className="adm-muted">Saving clears the test and approval.</span>
        </div>
      ) : null}
    </div>
  );
}

function PreviewSection({ id, mode, dirty }: { id?: string; mode?: "welcome" | "backfill"; dirty: boolean }) {
  const preview = useQuery(emailPreviewRef, id ? { id } : mode ? { mode } : {});
  return (
    <Section title={dirty ? "Preview of the saved version" : "Preview"}>
      {preview === undefined ? <Loading /> : preview === null ? <p className="adm-muted">No preview.</p> : (
        // sandbox="" blocks scripts and navigation, so the preview can only be looked at.
        <iframe className="adm-preview" title={"Preview: " + preview.subject} sandbox="" srcDoc={preview.html} />
      )}
    </Section>
  );
}

function EmailColumns({ editor, preview }: { editor: ReactNode; preview: ReactNode }) {
  return (
    <Columns even>
      {editor}
      {preview}
    </Columns>
  );
}

const TEST_FIRST = <span className="adm-muted">Approve unlocks after a test.</span>;
const PERKS_NOTE = <p className="adm-muted">Approved perks are added under the message.</p>;

// ---------------------------------------------------------------------------
// Weekly prize and perks emails
// ---------------------------------------------------------------------------

function CampaignDetail({ campaign, winners, reach, live, onBack }: {
  campaign: EmailCampaign;
  winners: Array<EmailWinnerOption>;
  reach: string;
  live: boolean;
  onBack: () => void;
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
  const [confirm, setConfirm] = useState<"send" | "delete" | null>(null);
  const [scheduling, setScheduling] = useState(false);
  const [when, setWhen] = useState("");

  const { id, status } = campaign;
  const editable = status === "draft" || status === "approved";
  const editor = useCopy(id, { subject: campaign.subject, body: campaign.body });
  const blocked = busy || editor.dirty;
  const sendAt = when ? new Date(when).getTime() : NaN;
  const chip = CAMPAIGN[status];

  const footer =
    confirm === "send" && status === "approved" && !editor.dirty ? (
      <Confirm
        busy={busy}
        action={live ? `Yes, send to ${reach}` : "Run dry run"}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void run(() => sendNow({ id })).then(() => setConfirm(null))}
      >
        {live
          ? <>Send &ldquo;{campaign.subject}&rdquo; to <strong>{reach}</strong> now? This can&apos;t be undone.</>
          : `Dry run: count the ${reach} this would reach. Nothing is sent.`}
      </Confirm>
    ) : confirm === "delete" && editable ? (
      <Confirm
        danger
        busy={busy}
        action="Yes, delete this email"
        keepLabel="Keep"
        onCancel={() => setConfirm(null)}
        onConfirm={() =>
          void run(() => remove({ id }), { done: "Email deleted" }).then((ok) => {
            if (!ok) return;
            editor.setDraft(null);
            onBack();
          })
        }
      >
        Delete &ldquo;{campaign.subject}&rdquo;?
      </Confirm>
    ) : (
      <div className="adm-stack">
        {editable && editor.dirty ? <p className="adm-muted">Save your changes before testing or sending.</p> : null}
        {status === "approved" && scheduling ? (
          <div className="adm-row adm-schedule">
            <Field label="Day and time" hint="In your local time">
              <input
                className="adm-input"
                type="datetime-local"
                value={when}
                onChange={(event) => setWhen(event.target.value)}
              />
            </Field>
            <Button
              variant="primary"
              disabled={blocked || Number.isNaN(sendAt)}
              onClick={() => void run(() => schedule({ id, sendAt }), { done: "Email scheduled" }).then((ok) => { if (ok) setScheduling(false); })}
            >
              Schedule
            </Button>
            <Button onClick={() => setScheduling(false)}>Cancel</Button>
            {Number.isNaN(sendAt) ? null : (
              <span className="adm-muted">{formatDate(sendAt, "America/Los_Angeles")} PT, to {reach}</span>
            )}
          </div>
        ) : (
          <div className="adm-row">
            {status === "draft" ? (
              <Button
                variant={campaign.testedAt === null ? "default" : "primary"}
                disabled={blocked || campaign.testedAt === null}
                onClick={() => void run(() => approve({ id }), { done: "Approved" })}
              >
                Approve
              </Button>
            ) : null}
            {status === "approved" ? (
              <>
                <Button variant="primary" icon={Send} disabled={blocked} onClick={() => setConfirm("send")}>Send now</Button>
                <Button icon={CalendarClock} disabled={blocked} onClick={() => setScheduling(true)}>Schedule</Button>
              </>
            ) : null}
            {editable ? (
              <Button
                variant={status === "draft" && campaign.testedAt === null ? "primary" : "default"}
                disabled={blocked}
                onClick={() => void run(() => sendTest({ id }), { done: live ? "Test sent to you" : "Dry run logged" })}
              >
                {campaign.testedAt === null ? "Send test to me" : "Send test again"}
              </Button>
            ) : null}
            {status === "scheduled" ? (
              <Button disabled={busy} onClick={() => void run(() => cancel({ id }), { done: "Schedule cancelled" })}>
                Cancel schedule
              </Button>
            ) : null}
            {status === "sending" ? (
              <Button disabled={busy} onClick={() => void run(() => resume({ id }), { done: "Send resumed" })}>
                Resume send
              </Button>
            ) : null}
            {editable ? <Button variant="quiet" onClick={() => setConfirm("delete")}>Delete</Button> : null}
            {status === "draft" && campaign.testedAt === null ? TEST_FIRST : null}
            {status === "sent" ? <span className="adm-muted">Sent emails are read only.</span> : null}
          </div>
        )}
      </div>
    );

  return (
    <Detail
      title={campaignLabel(campaign)}
      status={<Status tone={chip.tone} icon={chip.icon}>{chip.label}</Status>}
      onBack={onBack}
      footer={<div className="adm-stack"><ErrorText>{error}</ErrorText>{footer}</div>}
    >
      <EmailColumns
        editor={
          <>
            {status === "draft" ? <Steps tested={campaign.testedAt !== null} approved={false} /> : null}
            {status === "scheduled" && campaign.scheduledFor !== null ? (
              <p>
                Goes out <strong>{formatDate(campaign.scheduledFor)}</strong> your time,{" "}
                {formatDate(campaign.scheduledFor, "America/Los_Angeles")} PT.
              </p>
            ) : null}
            {status === "sending" ? (
              <p>{campaign.sentCount ?? 0} sent so far. If the count stops moving, resume. Nobody is emailed twice.</p>
            ) : null}
            {status === "sent" && campaign.sentAt !== null ? (
              <p>Sent to <strong>{people(campaign.sentCount ?? 0)}</strong> on {formatDate(campaign.sentAt)}.</p>
            ) : null}
            {campaign.dryRunAt !== null && status !== "sent" ? (
              <p className="adm-muted">
                Dry run {formatDate(campaign.dryRunAt)} would have reached {people(campaign.dryRunCount ?? 0)}.
              </p>
            ) : null}
            <CopyEditor
              editor={editor}
              locked={!editable}
              busy={busy}
              onSave={(copy) => run(() => update({ id, ...copy }), { done: "Saved" })}
            />
            {campaign.kind === "perks" ? PERKS_NOTE : (
              <WinnerPicker
                selectedIds={campaign.winnerSubmissionIds}
                available={winners}
                editable={editable}
                busy={busy}
                onChange={(next) => void run(() => updateWinners({ id, winnerSubmissionIds: next }))}
              />
            )}
          </>
        }
        preview={<PreviewSection id={id} dirty={editor.dirty} />}
      />
    </Detail>
  );
}

function WinnerPicker({ selectedIds, available, editable, busy, onChange }: {
  selectedIds: Array<string>;
  available: Array<EmailWinnerOption>;
  editable: boolean;
  busy: boolean;
  onChange: (nextIds: Array<string>) => void;
}) {
  if (!editable) {
    const labels = available.filter((w) => selectedIds.includes(w.id)).map((w) => `${w.label}: ${w.title}`);
    return labels.length > 0 ? <p className="adm-muted">Included winners: {labels.join(", ")}</p> : null;
  }
  return (
    <Section title="Include winners">
      {available.length === 0 ? (
        <p className="adm-muted">No winners picked yet. Pick one in Submissions to link it here.</p>
      ) : (
        <>
          <div className="adm-checks">
            {available.map((winner) => (
              <Checkbox
                key={winner.id}
                checked={selectedIds.includes(winner.id)}
                disabled={busy}
                onChange={(on) =>
                  onChange(on ? [...selectedIds, winner.id] : selectedIds.filter((id) => id !== winner.id))
                }
              >
                {winner.label}: <strong>{winner.title}</strong> by {winner.builder}
                {winner.status !== "approved" ? <span className="adm-muted"> (not approved in the gallery yet)</span> : null}
              </Checkbox>
            ))}
          </div>
          <p className="adm-muted">Adds links to the gallery week, live app and GitHub. Changes clear the test and approval.</p>
        </>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Welcome email
// ---------------------------------------------------------------------------

function WelcomeDetail({ state, onBack }: { state: EmailState; onBack: () => void }) {
  const { welcome } = state;
  const update = useMutation(emailUpdateWelcomeRef);
  const sendTest = useMutation(emailSendTestRef);
  const approve = useMutation(emailApproveWelcomeRef);
  const setAuto = useMutation(emailSetWelcomeAutoSendRef);
  const sendQueued = useMutation(emailSendQueuedWelcomesRef);
  const { run, error, busy } = useRun();
  const [confirming, setConfirming] = useState(false);
  const approved = welcome.approvedAt !== null;
  const queued = welcome.queued === 500 ? "500+ people" : people(welcome.queued);
  const editor = useCopy("welcome", { subject: welcome.subject, body: welcome.body });
  const blocked = busy || editor.dirty;

  return (
    <Detail
      title="Welcome email"
      status={
        <Status tone={welcome.autoSend ? "ok" : "neutral"} icon={welcome.autoSend ? CircleCheck : CircleDashed}>
          {welcome.autoSend ? "Auto-send on" : "Auto-send off"}
        </Status>
      }
      onBack={onBack}
      footer={
        <div className="adm-stack">
          <ErrorText>{error}</ErrorText>
          {confirming && approved && !editor.dirty ? (
            <Confirm
              busy={busy}
              action={state.live ? `Yes, send to ${queued}` : "Run dry run"}
              onCancel={() => setConfirming(false)}
              onConfirm={() => void run(() => sendQueued({})).then(() => setConfirming(false))}
            >
              {state.live
                ? <>Send the welcome email to <strong>{queued}</strong> now? This can&apos;t be undone.</>
                : `Dry run: count the ${queued} waiting. Nothing is sent.`}
            </Confirm>
          ) : (
            <>
              {editor.dirty ? <p className="adm-muted">Save your changes before testing or sending.</p> : null}
              <div className="adm-row">
                {approved ? null : (
                  <Button
                    variant={welcome.testedAt === null ? "default" : "primary"}
                    disabled={blocked || welcome.testedAt === null}
                    onClick={() => void run(() => approve({}), { done: "Approved" })}
                  >
                    Approve
                  </Button>
                )}
                {welcome.queued > 0 && approved ? (
                  <Button variant="primary" icon={Send} disabled={blocked} onClick={() => setConfirming(true)}>
                    Send to {queued} waiting
                  </Button>
                ) : null}
                <Button
                  variant={!approved && welcome.testedAt === null ? "primary" : "default"}
                  disabled={blocked}
                  onClick={() => void run(() => sendTest({}), { done: state.live ? "Test sent to you" : "Dry run logged" })}
                >
                  {welcome.testedAt === null ? "Send test to me" : "Send test again"}
                </Button>
                {!approved && welcome.testedAt === null ? TEST_FIRST : null}
              </div>
            </>
          )}
        </div>
      }
    >
      <EmailColumns
        editor={
          <>
            <Steps tested={welcome.testedAt !== null} approved={approved} />
            <div>
              <Switch
                checked={welcome.autoSend}
                disabled={busy || (!approved && !welcome.autoSend)}
                onChange={(on) => void run(() => setAuto({ on }), { done: on ? "Auto-send is on" : "Auto-send is off" })}
              >
                Send to each new person as they join
              </Switch>
              <p className="adm-muted">
                {approved
                  ? "Turns itself off if you edit this email or change a perk."
                  : "Approve the email to unlock auto-send and the queue."}
              </p>
            </div>
            <CopyEditor
              editor={editor}
              locked={false}
              busy={busy}
              onSave={(copy) => run(() => update(copy), { done: "Saved" })}
            />
            {PERKS_NOTE}
            <Section title={welcome.queued === 0 ? "Nobody is waiting" : `${queued} waiting`}>
              {welcome.queue.length > 0 ? (
                <p className="adm-secondary">
                  {welcome.queue.slice(0, 8).map((entry) => entry.email).join(", ")}
                  {welcome.queued > 8 ? " and more" : ""}
                </p>
              ) : null}
            </Section>
            <Section title={`Received by ${people(welcome.sentCount)}`}>
              {welcome.recentSent.length > 0 ? (
                <details className="adm-more">
                  <summary>Show recent</summary>
                  <Facts rows={welcome.recentSent.map((entry) => [entry.email, formatDate(entry.sentAt)] as const)} />
                </details>
              ) : null}
            </Section>
          </>
        }
        preview={<PreviewSection dirty={editor.dirty} />}
      />
    </Detail>
  );
}

function BackfillDetail({ state, onBack }: { state: EmailState; onBack: () => void }) {
  const { backfill } = state;
  const update = useMutation(emailUpdateBackfillRef);
  const sendTest = useMutation(emailSendTestRef);
  const approve = useMutation(emailApproveBackfillRef);
  const sendNow = useMutation(emailSendBackfillNowRef);
  const archive = useMutation(emailArchiveBackfillRef);
  const { run, error, busy } = useRun();
  const [confirming, setConfirming] = useState(false);
  const sent = backfill.sentAt !== null;
  const approved = backfill.approvedAt !== null;
  const target = plural(backfill.eligibleCount, "earlier account");
  const editor = useCopy("backfill", { subject: backfill.subject, body: backfill.body });
  const blocked = busy || editor.dirty;

  return (
    <Detail
      title="Welcome backfill"
      status={
        <Status tone={approved && !sent ? "ok" : "neutral"} icon={sent ? Mail : approved ? CircleCheck : CircleDashed}>
          {sent ? "Sent" : approved ? "Approved" : "Draft"}
        </Status>
      }
      onBack={onBack}
      footer={
        <div className="adm-stack">
          <ErrorText>{error}</ErrorText>
          {confirming && approved && !sent && !editor.dirty ? (
            <Confirm
              busy={busy}
              action={state.live ? `Yes, send to ${target}` : "Run dry run"}
              onCancel={() => setConfirming(false)}
              onConfirm={() => void run(() => sendNow({})).then(() => setConfirming(false))}
            >
              {state.live
                ? <>Send &ldquo;{backfill.subject}&rdquo; to <strong>{target}</strong> now? This can&apos;t be undone.</>
                : `Dry run: count ${target}. Nothing is sent.`}
            </Confirm>
          ) : (
            <>
              {editor.dirty && !sent ? <p className="adm-muted">Save your changes before testing or sending.</p> : null}
              <div className="adm-row">
                {sent ? (
                  <Button
                    disabled={busy}
                    onClick={() => void run(() => archive({}), { done: "Archived" }).then((ok) => { if (ok) onBack(); })}
                  >
                    Archive
                  </Button>
                ) : (
                  <>
                    {approved ? (
                      backfill.eligibleCount > 0 ? (
                        <Button variant="primary" icon={Send} disabled={blocked} onClick={() => setConfirming(true)}>
                          Send to {target}
                        </Button>
                      ) : null
                    ) : (
                      <Button
                        variant={backfill.testedAt === null ? "default" : "primary"}
                        disabled={blocked || backfill.testedAt === null}
                        onClick={() => void run(() => approve({}), { done: "Approved" })}
                      >
                        Approve
                      </Button>
                    )}
                    <Button
                      variant={backfill.testedAt === null ? "primary" : "default"}
                      disabled={blocked}
                      onClick={() =>
                        void run(() => sendTest({ mode: "backfill" }), {
                          done: state.live ? "Test sent to you" : "Dry run logged",
                        })
                      }
                    >
                      {backfill.testedAt === null ? "Send test to me" : "Send test again"}
                    </Button>
                    {!approved && backfill.testedAt === null ? TEST_FIRST : null}
                  </>
                )}
              </div>
            </>
          )}
        </div>
      }
    >
      <EmailColumns
        editor={
          <>
            {sent ? null : <Steps tested={backfill.testedAt !== null} approved={approved} />}
            <p className="adm-secondary">
              {backfill.sentAt !== null
                ? `Sent to ${people(backfill.sentCount ?? 0)} on ${formatDate(backfill.sentAt)}. Nobody is emailed twice.`
                : backfill.eligibleCount === 0
                  ? "Every verified account already has the welcome email."
                  : `One-time send to ${target} without the welcome email. Goes out in batches, and nobody is emailed twice.`}
            </p>
            <CopyEditor
              editor={editor}
              locked={sent}
              busy={busy}
              onSave={(copy) => run(() => update(copy), { done: "Saved" })}
            />
            {PERKS_NOTE}
          </>
        }
        preview={<PreviewSection mode="backfill" dirty={editor.dirty} />}
      />
    </Detail>
  );
}

// ---------------------------------------------------------------------------
// Perks
// ---------------------------------------------------------------------------

const EMPTY_PERK: PerkInput = { partner: "", offer: "", howToClaim: "", claimUrl: null, code: null };

function PerkDetail({ perk, onBack }: { perk: AdminPerk | null; onBack: () => void }) {
  const save = useMutation(perksSaveRef);
  const setApproved = useMutation(perksSetApprovedRef);
  const remove = useMutation(perksRemoveRef);
  const { run, error, busy } = useRun();
  const [draft, setDraft] = useDraft<PerkInput>(`perk:${perk?.id ?? "new"}`);
  const [confirming, setConfirming] = useState(false);
  const values: PerkInput = draft ?? perk ?? EMPTY_PERK;
  const set = (field: keyof PerkInput) => (event: { target: { value: string } }) =>
    setDraft({ ...values, [field]: event.target.value });

  function submit(event: FormEvent) {
    event.preventDefault();
    // Send only the fields perks:save validates. AdminPerk also carries approved and updatedAt.
    void run(
      () =>
        save({
          ...(perk ? { id: perk.id } : {}),
          partner: values.partner,
          offer: values.offer,
          howToClaim: values.howToClaim,
          claimUrl: values.claimUrl || null,
          code: values.code || null,
        }),
      { done: "Perk saved" },
    ).then((ok) => {
      if (!ok) return;
      setDraft(null);
      if (!perk) onBack();
    });
  }

  return (
    <Detail
      title={perk?.partner ?? "New perk"}
      status={perk ? (
        <Status tone={perk.approved ? "ok" : "neutral"} icon={perk.approved ? CircleCheck : CircleDashed}>
          {perk.approved ? "Approved" : "Not approved"}
        </Status>
      ) : null}
      onBack={onBack}
      footer={
        <div className="adm-stack">
          <ErrorText>{error}</ErrorText>
          {confirming && perk ? (
            <Confirm
              danger
              busy={busy}
              action={`Yes, remove ${perk.partner}`}
              keepLabel="Keep"
              onCancel={() => setConfirming(false)}
              onConfirm={() =>
                void run(() => remove({ id: perk.id }), { done: `Removed ${perk.partner}` }).then((ok) => {
                  if (!ok) return;
                  setDraft(null);
                  onBack();
                })
              }
            >
              Remove the {perk.partner} perk? It disappears from emails and profiles.
            </Confirm>
          ) : (
            <div className="adm-row">
              {draft !== null || !perk ? (
                <>
                  <Button type="submit" form="adm-perk" variant="primary" disabled={busy}>
                    {busy ? "Saving…" : "Save perk"}
                  </Button>
                  <Button disabled={busy} onClick={() => { setDraft(null); if (!perk) onBack(); }}>
                    {perk ? "Discard" : "Cancel"}
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant={perk.approved ? "default" : "primary"}
                    disabled={busy}
                    onClick={() =>
                      void run(() => setApproved({ id: perk.id, approved: !perk.approved }), {
                        done: perk.approved ? `${perk.partner} is hidden from builders` : `Approved ${perk.partner}`,
                      })
                    }
                  >
                    {perk.approved ? "Unapprove" : "Approve"}
                  </Button>
                  <Button variant="quiet" onClick={() => setConfirming(true)}>Remove</Button>
                </>
              )}
            </div>
          )}
        </div>
      }
    >
      <form id="adm-perk" className="adm-col adm-narrow" onSubmit={submit}>
        <p className="adm-secondary">
          Approved perks show in the perks and welcome emails and on signed-in profiles. Saving or approving one means
          both emails need a new test.
        </p>
        <Field label="Partner">
          <input className="adm-input" required maxLength={60} value={values.partner} onChange={set("partner")} />
        </Field>
        <Field label="Offer" hint="As builders will read it">
          <input className="adm-input" required maxLength={160} value={values.offer} onChange={set("offer")} />
        </Field>
        <Field label="How to claim">
          <textarea
            className="adm-input"
            rows={4}
            required
            maxLength={600}
            value={values.howToClaim}
            onChange={set("howToClaim")}
          />
        </Field>
        <Field label="Code" hint="Optional. Stored in Convex only, never in git">
          <input
            className="adm-input"
            autoComplete="off"
            spellCheck={false}
            maxLength={100}
            value={values.code ?? ""}
            onChange={set("code")}
          />
        </Field>
        <Field label="Claim link" hint="Optional. Starts with https://">
          <input className="adm-input" type="url" maxLength={300} value={values.claimUrl ?? ""} onChange={set("claimUrl")} />
        </Field>
      </form>
    </Detail>
  );
}

// ---------------------------------------------------------------------------
// Delivery log
// ---------------------------------------------------------------------------

function DeliveryDetail({ state, onBack }: { state: EmailState; onBack: () => void }) {
  return (
    <Detail title="Delivery log" onBack={onBack}>
      <div className="adm-col">
        <p className="adm-secondary">
          {state.unsubscribed === 0
            ? "Nobody has unsubscribed, bounced or complained."
            : `${people(state.unsubscribed)} will not be emailed again after unsubscribing, bouncing or marking spam.`}
        </p>
        {state.problems.length > 0 ? (
          <Section title="Problems">
            <LogTable
              label="Bounces, complaints and failures"
              rows={state.problems.map((entry) => ({
                email: entry.email,
                detail: entry.error ?? "",
                status: entry.status,
                bad: true,
                at: entry.updatedAt,
              }))}
            />
          </Section>
        ) : null}
        <Section title="Recent emails">
          {state.recent.length > 0 ? (
            <LogTable
              label="Recent emails"
              rows={state.recent.map((entry) => ({
                email: entry.email,
                detail: entry.kind,
                status: entry.status,
                bad: /bounce|fail|complain/.test(entry.status),
                at: entry.createdAt,
              }))}
            />
          ) : (
            <Empty title="No emails yet" />
          )}
        </Section>
      </div>
    </Detail>
  );
}

function LogTable({ label, rows }: {
  label: string;
  rows: Array<{ email: string; detail: string; status: string; bad: boolean; at: number }>;
}) {
  return (
    <div className="adm-panel">
      <table className="adm-table adm-table-log" aria-label={label}>
        <thead>
          <tr><th scope="col">Recipient</th><th scope="col">Status</th><th scope="col">Email</th><th scope="col">When</th></tr>
        </thead>
        <tbody>
          {rows.map((entry, index) => (
            <tr key={index}>
              <td>{entry.email}</td>
              <td><Status tone={entry.bad ? "bad" : "neutral"} icon={entry.bad ? undefined : Mail}>{entry.status.replace(/_/g, " ")}</Status></td>
              <td className="adm-secondary">{entry.detail}</td>
              <td className="adm-muted">{formatDate(entry.at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
