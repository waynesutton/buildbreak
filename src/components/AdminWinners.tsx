import { useState } from "react";
import {
  CircleCheck,
  CircleDashed,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Github,
  Link2,
  Lock,
  Mail,
  Pencil,
  RefreshCw,
  Send,
  Sparkles,
  Trophy,
} from "lucide-react";
import { useMutation, useQuery } from "convex/react";
import {
  emailPreviewWinnerRef,
  emailSendWinnerRef,
  emailSendWinnerTestRef,
  judgingListWinnersRef,
  judgingSetWinnerPublishedRef,
  judgingUpdateFulfillmentRef,
  prizeChecklistListRef,
  prizeChecklistSaveRef,
  prizeChecklistSetSentRef,
  winnerPostsListRef,
  winnerPostsWriteMissingRef,
  winnerPostsWriteRef,
  type AdminWinnerSlot,
  type PrizeChecklist,
  type WinnerPost,
} from "../lib/convexApi";
import type { AdminView } from "../lib/useAdminLocation";
import { buildLogUrl, contactRows } from "./AdminSubmissionDetail";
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
  LinkButton,
  ListGroup,
  ListItem,
  Loading,
  PageBar,
  plural,
  Section,
  Split,
  Status,
  useDraft,
  useRun,
  useToast,
} from "./AdminUi";
import { AdminVideo } from "./AdminVideo";
import { stackNames, weekLabel } from "./GalleryPages";

type Winner = NonNullable<AdminWinnerSlot["winner"]>;

function slotTitle(slotKey: string): string {
  return slotKey === "grand" ? "Grand Prize" : `${weekLabel(slotKey)} Winner`;
}

function formatHandoffText(slot: AdminWinnerSlot): string {
  const w = slot.winner;
  if (!w) return "";
  const lines = [
    `Build Break - ${slotTitle(slot.slotKey)}`,
    `App: ${w.title}`,
    `Live URL: ${w.demoUrl}`,
    `GitHub Repo: ${w.repoUrl}`,
    `Summary: ${w.summary}`,
    `Stack: ${stackNames(w.stack).join(", ") || "not given"}`,
    w.verifiedPartners.length > 0
      ? `Verified in code: ${stackNames(w.verifiedPartners).join(", ")}`
      : null,
    `Builder: ${w.builderName}`,
    w.builderEmail ? `Builder Email: ${w.builderEmail}` : null,
    w.builderGithubLogin ? `Builder GitHub: https://github.com/${w.builderGithubLogin}` : null,
    w.xHandle ? `Builder X: https://x.com/${w.xHandle}` : null,
    w.linkedinUrl ? `Builder LinkedIn: ${w.linkedinUrl}` : null,
    w.teammateName ? `Teammate: ${w.teammateName}` : null,
    w.teammateEmail ? `Teammate Email: ${w.teammateEmail}` : null,
    w.teammate ? `Teammate X: https://x.com/${w.teammate}` : null,
    w.teammateLinkedinUrl ? `Teammate LinkedIn: ${w.teammateLinkedinUrl}` : null,
  ];
  return lines.filter(Boolean).join("\n");
}

function csvCell(value: string | null | undefined): string {
  const text = (value ?? "").replace(/"/g, '""');
  return `"${text}"`;
}

function downloadWinnersCsv(slots: Array<AdminWinnerSlot>, checklists: Array<PrizeChecklist>) {
  const headers = [
    "Slot",
    "Published",
    "App",
    "Live URL",
    "GitHub Repo",
    "Stack",
    "Verified Stack",
    "Builder Name",
    "Builder Email",
    "Builder GitHub",
    "Builder X",
    "Builder LinkedIn",
    "Teammate Name",
    "Teammate Email",
    "Teammate X",
    "Teammate LinkedIn",
    "Winner Notified",
    "Convex Prize Sent",
    "Partner Credits Sent",
    "Prizes Still To Send",
    "Ops Notes",
  ];
  const rows = slots
    .filter((s) => s.winner !== null)
    .map((s) => {
      const w = s.winner!;
      const items = itemsFor(checklists, s.slotKey);
      const convexItems = items.filter((item) => item.partner === "Convex");
      const partnerItems = items.filter((item) => item.partner !== "Convex");
      // A week without a list falls back to the two plain checkboxes.
      const sent = (group: typeof items, at: number | null) =>
        (group.length > 0 ? group.every((item) => item.sentAt !== null) : at !== null) ? "Yes" : "No";
      return [
        slotTitle(s.slotKey),
        s.published ? "Yes" : "No",
        w.title,
        w.demoUrl,
        w.repoUrl,
        stackNames(w.stack).join("; "),
        stackNames(w.verifiedPartners).join("; "),
        w.builderName,
        w.builderEmail,
        w.builderGithubLogin,
        w.xHandle ? `@${w.xHandle}` : "",
        w.linkedinUrl,
        w.teammateName,
        w.teammateEmail,
        w.teammate ? `@${w.teammate}` : "",
        w.teammateLinkedinUrl,
        w.fulfillment.winnerNotifiedAt ? "Yes" : "No",
        sent(convexItems, w.fulfillment.convexPrizeSentAt),
        sent(partnerItems, w.fulfillment.partnerCreditsSentAt),
        items.filter((item) => item.sentAt === null).map((item) => `${item.partner}: ${item.prize}`).join("; "),
        w.fulfillment.opsNotes,
      ]
        .map(csvCell)
        .join(",");
    });
  const csv = [headers.map(csvCell).join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "buildbreak-winners.csv";
  link.click();
  URL.revokeObjectURL(url);
}

function itemsFor(checklists: Array<PrizeChecklist>, slotKey: string): PrizeChecklist["items"] {
  return checklists.find((list) => list.slotKey === slotKey)?.items ?? [];
}

/** Telling the winner counts as one step, then one per prize. */
function progress(winner: Winner, items: PrizeChecklist["items"]): string {
  const { winnerNotifiedAt, convexPrizeSentAt, partnerCreditsSentAt } = winner.fulfillment;
  const steps = items.length > 0
    ? [winnerNotifiedAt, ...items.map((item) => item.sentAt)]
    : [winnerNotifiedAt, convexPrizeSentAt, partnerCreditsSentAt];
  return `${steps.filter((at) => at !== null).length} of ${steps.length}`;
}

export function AdminWinners({ isSuperAdmin, item, onItem, onNavigate }: {
  isSuperAdmin: boolean;
  item: string | null;
  onItem: (slotKey: string | null) => void;
  onNavigate: (view: AdminView) => void;
}) {
  const slots = useQuery(judgingListWinnersRef, {});
  const checklists = useQuery(prizeChecklistListRef, {});
  const posts = useQuery(winnerPostsListRef, isSuperAdmin ? {} : "skip");
  const writeMissing = useMutation(winnerPostsWriteMissingRef);
  const backfill = useRun();
  const toast = useToast();
  const [copyError, setCopyError] = useState<string | null>(null);

  if (slots === undefined || checklists === undefined) return <Loading />;

  const filled = slots.filter((slot) => slot.winner !== null);
  const waiting = slots.filter((slot) => slot.winner === null);
  const published = filled.filter((slot) => slot.published).length;
  const missing = (posts ?? []).filter((post) => post.text === null && !isWriting(post)).length;
  const opened = slots.find((slot) => slot.slotKey === item);
  const active = opened ?? filled[0] ?? slots[0];

  async function copy(text: string, message: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopyError(null);
      toast(message);
    } catch {
      setCopyError("Couldn't copy. Allow clipboard access and try again.");
    }
  }

  const row = (slot: AdminWinnerSlot) => {
    const Icon = slot.kind === "grand" ? Crown : slot.winner ? Trophy : CircleDashed;
    return (
      <ListItem
        key={slot.slotKey}
        selected={slot.slotKey === active?.slotKey}
        onSelect={() => onItem(slot.slotKey)}
        icon={<Icon aria-hidden="true" className={slot.winner ? "adm-tone-ok" : "adm-muted"} />}
        title={slot.winner?.title ?? slotTitle(slot.slotKey)}
        meta={slot.winner ? `${slotTitle(slot.slotKey)}, ${slot.winner.builderName}` : "No winner picked yet"}
        right={slot.winner ? <span className="adm-muted">{progress(slot.winner, itemsFor(checklists, slot.slotKey))}</span> : null}
      />
    );
  };

  return (
    <div className="adm-page adm-page-fill">
      <PageBar
        actions={
          <>
            {missing > 0 ? (
              <Button
                icon={Sparkles}
                disabled={backfill.busy}
                onClick={() => void backfill.run(() => writeMissing({}), { done: "Writing the missing posts" })}
              >
                {`Write ${plural(missing, "missing post")}`}
              </Button>
            ) : null}
            <Button
              icon={Copy}
              disabled={filled.length === 0}
              onClick={() => void copy(filled.map(formatHandoffText).join("\n\n---\n\n"), "Copied every partner sheet")}
            >
              Copy all partner sheets
            </Button>
            <Button icon={Download} disabled={filled.length === 0} onClick={() => downloadWinnersCsv(slots, checklists)}>
              Export CSV
            </Button>
          </>
        }
      >
        <p className="adm-secondary">
          {filled.length} of {slots.length} picked, {published} published in the <a href="/gallery">gallery</a>.
          Unpublished picks stay private to admins.
        </p>
      </PageBar>
      <ErrorText>{copyError ?? backfill.error}</ErrorText>
      <Split
        label="Winner slots"
        open={opened !== undefined}
        list={
          <>
            <ListGroup label="Picked" icon={CircleCheck} tone="ok" count={filled.length}>{filled.map(row)}</ListGroup>
            <ListGroup label="Not picked" icon={CircleDashed} count={waiting.length}>{waiting.map(row)}</ListGroup>
          </>
        }
      >
        {active ? (
          <WinnerDetail
            key={active.slotKey + (active.winner?.id ?? "")}
            slot={active}
            isSuperAdmin={isSuperAdmin}
            onBack={() => onItem(null)}
            onCopy={() => void copy(formatHandoffText(active), `Copied the ${slotTitle(active.slotKey)} sheet`)}
            onNavigate={onNavigate}
            items={itemsFor(checklists, active.slotKey)}
            post={posts?.find((post) => post.slotKey === active.slotKey)}
            onCopyPost={(text) => void copy(text, "Copied the X post")}
          />
        ) : null}
      </Split>
    </div>
  );
}

function WinnerDetail({ slot, isSuperAdmin, onBack, onCopy, onNavigate, items, post, onCopyPost }: {
  slot: AdminWinnerSlot;
  isSuperAdmin: boolean;
  onBack: () => void;
  onCopy: () => void;
  onNavigate: (view: AdminView) => void;
  items: PrizeChecklist["items"];
  post: WinnerPost | undefined;
  onCopyPost: (text: string) => void;
}) {
  const setPublished = useMutation(judgingSetWinnerPublishedRef);
  const updateFulfillment = useMutation(judgingUpdateFulfillmentRef);
  const { run, error, busy } = useRun();
  const winner = slot.winner;
  const [notes, setNotes] = useDraft<string>(`winner-notes:${winner?.id ?? slot.slotKey}`);
  const [composing, setComposing] = useState(false);

  if (!winner) {
    return (
      <Detail title={slotTitle(slot.slotKey)} onBack={onBack}>
        <Empty title="No winner picked yet">
          <p>Approve an entry in Submissions, then pick it as the winner.</p>
          <Button onClick={() => onNavigate("submissions")}>Open submissions</Button>
        </Empty>
        {isSuperAdmin ? <PrizeListSection slotKey={slot.slotKey} submissionId={null} items={items} canEdit /> : null}
      </Detail>
    );
  }

  const steps = winner.fulfillment;
  const save = (
    patch: { winnerNotified?: boolean; convexPrizeSent?: boolean; partnerCreditsSent?: boolean; opsNotes?: string },
    done?: string,
  ) => run(() => updateFulfillment({ submissionId: winner.id, ...patch }), { done });
  const canEmail = isSuperAdmin && Boolean(winner.builderEmail || winner.teammateEmail);

  return (
    <Detail
      title={winner.title}
      status={
        <>
          <span className="adm-muted">{slotTitle(slot.slotKey)}</span>
          <Status tone={slot.published ? "ok" : "neutral"} icon={slot.published ? Eye : Lock}>
            {slot.published ? "Published" : "Private"}
          </Status>
        </>
      }
      onBack={onBack}
      footer={
        <div className="adm-stack">
          <ErrorText>{error}</ErrorText>
          <div className="adm-row">
            {canEmail ? (
              <Button
                variant={composing ? "default" : "primary"}
                icon={Mail}
                aria-expanded={composing}
                onClick={() => setComposing((open) => !open)}
              >
                {composing ? "Close winner email" : "Email winner"}
              </Button>
            ) : null}
            {isSuperAdmin ? (
              <Button
                icon={slot.published ? Lock : Eye}
                disabled={busy}
                onClick={() =>
                  void run(() => setPublished({ slotKey: slot.slotKey, published: !slot.published }), {
                    done: slot.published ? "Removed from the gallery" : "Published in the gallery",
                  })
                }
              >
                {slot.published ? "Unpublish" : "Publish to gallery"}
              </Button>
            ) : null}
            <Button icon={Copy} onClick={onCopy}>Copy partner sheet</Button>
          </div>
        </div>
      }
    >
      <Columns>
        <>
          {composing && canEmail ? <WinnerEmailComposer slotKey={slot.slotKey} winner={winner} /> : null}
          {post ? <WinnerPostSection post={post} published={slot.published} onCopy={onCopyPost} /> : null}
          <Section title="Prize steps">
            <div className="adm-checks">
              <Checkbox
                checked={steps.winnerNotifiedAt !== null}
                disabled={busy}
                onChange={(on) => void save({ winnerNotified: on })}
              >
                Winner notified
              </Checkbox>
              {items.length === 0 ? (
                <>
                  <Checkbox
                    checked={steps.convexPrizeSentAt !== null}
                    disabled={busy}
                    onChange={(on) => void save({ convexPrizeSent: on })}
                  >
                    Convex prize sent
                  </Checkbox>
                  <Checkbox
                    checked={steps.partnerCreditsSentAt !== null}
                    disabled={busy}
                    onChange={(on) => void save({ partnerCreditsSent: on })}
                  >
                    Partner credits sent
                  </Checkbox>
                </>
              ) : null}
            </div>
            <Field label="Private prize notes">
              <textarea
                className="adm-input"
                rows={2}
                placeholder="Codes sent, shipping status"
                value={notes ?? steps.opsNotes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </Field>
            {notes !== null && notes !== steps.opsNotes ? (
              <div className="adm-row">
                <Button
                  variant="primary"
                  disabled={busy}
                  onClick={() => void save({ opsNotes: notes }, "Note saved").then((ok) => { if (ok) setNotes(null); })}
                >
                  Save note
                </Button>
                <Button onClick={() => setNotes(null)}>Discard</Button>
              </div>
            ) : null}
          </Section>
          {items.length > 0 || isSuperAdmin ? (
            <PrizeListSection slotKey={slot.slotKey} submissionId={winner.id} items={items} canEdit={isSuperAdmin} />
          ) : null}
          <Section title="Project">
            {winner.screenshotUrl ? (
              <a className="adm-shot" href={winner.screenshotUrl} target="_blank" rel="noreferrer">
                <img src={winner.screenshotUrl} alt={`Image of ${winner.title}`} />
              </a>
            ) : null}
            <p className="adm-lead">{winner.summary}</p>
            <div className="adm-row">
              <LinkButton href={winner.demoUrl} icon={ExternalLink}>Live app</LinkButton>
              <LinkButton href={winner.repoUrl} icon={Github}>GitHub repo</LinkButton>
              {winner.hasHackathonMd ? (
                <LinkButton href={buildLogUrl(winner.repoUrl)} icon={FileText}>Build log</LinkButton>
              ) : null}
            </div>
          </Section>
          {winner.videoUrl ? <AdminVideo url={winner.videoUrl} title={winner.title} /> : null}
        </>
        <>
          <Section title="Builder"><Facts rows={contactRows(winner)} /></Section>
          <Section title="Stack">
            <Facts
              rows={[
                ["Built with", stackNames(winner.stack).join(", ") || "Not given"],
                ["Verified", stackNames(winner.verifiedPartners).join(", ")],
                ["AI score", winner.aiScore !== null ? `${winner.aiScore} of 10` : null],
              ]}
            />
          </Section>
          <Section title="Other ways to reach them">
            <div className="adm-row">
              {winner.builderEmail ? (
                <LinkButton
                  icon={Mail}
                  href={
                    "mailto:" +
                    encodeURIComponent(winner.builderEmail) +
                    (winner.teammateEmail ? "," + encodeURIComponent(winner.teammateEmail) : "") +
                    "?subject=" +
                    encodeURIComponent(`Build Break ${slotTitle(slot.slotKey)}: ${winner.title}`)
                  }
                >
                  Open in mail app
                </LinkButton>
              ) : null}
              {isSuperAdmin ? (
                <Button icon={Link2} onClick={() => onNavigate("email")}>Link in weekly email</Button>
              ) : null}
            </div>
          </Section>
        </>
      </Columns>
    </Detail>
  );
}

function PrizeListSection({ slotKey, submissionId, items, canEdit }: {
  slotKey: string;
  // Null until a winner is picked. The list shows without checkboxes.
  submissionId: string | null;
  items: PrizeChecklist["items"];
  canEdit: boolean;
}) {
  const setSent = useMutation(prizeChecklistSetSentRef);
  const saveList = useMutation(prizeChecklistSaveRef);
  const { run, error, busy } = useRun();
  const [draft, setDraft] = useDraft<string>(`prize-list:${slotKey}`);
  const [open, setOpen] = useState(false);
  const saved = items.map((item) => `${item.partner}: ${item.prize}`).join("\n");
  const text = draft ?? saved;
  const editing = open || draft !== null;
  const close = () => {
    setDraft(null);
    setOpen(false);
  };
  const sent = items.filter((item) => item.sentAt !== null).length;

  return (
    <Section
      title="Prizes to send"
      action={
        canEdit && !editing ? (
          <Button variant="quiet" icon={Pencil} onClick={() => setOpen(true)}>Edit list</Button>
        ) : null
      }
    >
      {editing ? (
        <>
          <Field label="Prize list" hint="One per line, as Partner: prize">
            <textarea
              className="adm-input"
              rows={Math.min(20, Math.max(6, text.split("\n").length + 1))}
              disabled={busy}
              value={text}
              onChange={(event) => setDraft(event.target.value)}
            />
          </Field>
          <div className="adm-row">
            <Button
              variant="primary"
              disabled={busy || text === saved}
              onClick={() =>
                void run(() => saveList({ slotKey, text }), {
                  done: "Prize list saved",
                  fallback: "Couldn't save. Write each line as Partner: prize.",
                }).then((ok) => { if (ok) close(); })
              }
            >
              Save list
            </Button>
            <Button disabled={busy} onClick={close}>{text === saved ? "Close" : "Discard"}</Button>
          </div>
        </>
      ) : items.length === 0 ? (
        <p className="adm-secondary">No prizes listed for this week yet.</p>
      ) : (
        <>
          <p className="adm-secondary">
            {submissionId ? `${sent} of ${items.length} sent` : "You can check these off once a winner is picked."}
          </p>
          <ul className="adm-prizes">
            {items.map((item) => {
              const label = <><strong>{item.partner}</strong> {item.prize}</>;
              return (
                <li key={item.id}>
                  {submissionId ? (
                    <Checkbox
                      checked={item.sentAt !== null}
                      disabled={busy}
                      onChange={(on) => void run(() => setSent({ slotKey, submissionId, itemId: item.id, sent: on }))}
                    >
                      {label}
                    </Checkbox>
                  ) : <span>{label}</span>}
                  {item.sentAt !== null ? <span className="adm-muted">Sent {formatDate(item.sentAt)}</span> : null}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <ErrorText>{error}</ErrorText>
    </Section>
  );
}

// A run that never reported back unlocks the button after 90 seconds, same as the server.
function isWriting(post: WinnerPost): boolean {
  return post.startedAt !== null && Date.now() - post.startedAt < 90_000;
}

function WinnerPostSection({ post, published, onCopy }: {
  post: WinnerPost;
  published: boolean;
  onCopy: (text: string) => void;
}) {
  const write = useMutation(winnerPostsWriteRef);
  const { run, error, busy } = useRun();
  const writing = isWriting(post);
  const { text, submissionId } = post;
  return (
    <Section title="X post">
      {text ? (
        <div className="adm-post">
          <p>{text}</p>
          <Button variant="quiet" icon={Copy} iconOnly onClick={() => onCopy(text)}>Copy X post</Button>
        </div>
      ) : (
        <p className="adm-secondary">A short post with the winner, what the app does, and links to the app and code.</p>
      )}
      {text && !published ? (
        <Status tone="warn">This winner is still private. Publish to the gallery before you post.</Status>
      ) : null}
      <ErrorText>{error ?? (writing ? null : post.error)}</ErrorText>
      <div className="adm-row">
        <Button
          icon={text ? RefreshCw : Sparkles}
          disabled={busy || writing}
          onClick={() => void run(() => write({ submissionId }))}
        >
          {writing ? "Writing…" : text ? "Rewrite" : "Write post"}
        </Button>
        {text ? <span className="adm-num adm-muted">{post.length} of 280</span> : null}
      </div>
    </Section>
  );
}

type WinnerDraft = { subject: string; body: string; includeTeammate: boolean };

function WinnerEmailComposer({ slotKey, winner }: { slotKey: string; winner: Winner }) {
  const { builderEmail, builderName, teammateEmail, teammateName } = winner;
  const prizeName = slotKey === "grand" ? "Grand Prize" : weekLabel(slotKey);
  const greeting = teammateName ? `${builderName} and ${teammateName}` : builderName;
  const [draft, setDraft] = useDraft<WinnerDraft>(`winner-email:${slotKey}:${winner.id}`);
  const { subject, body, includeTeammate } = draft ?? {
    subject: `You won Build Break ${prizeName}!`,
    body: [
      `Congrats ${greeting}!`,
      `Your project **${winner.title}** was selected as the Build Break ${prizeName} winner.`,
      "Reply directly to this email so we can coordinate your prize and partner credits.",
    ].join("\n\n"),
    includeTeammate: Boolean(teammateEmail),
  };
  const [showPreview, setShowPreview] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const { run, error, busy } = useRun();
  const sendTest = useMutation(emailSendWinnerTestRef);
  const sendWinner = useMutation(emailSendWinnerRef);

  const recipients = [
    ...(builderEmail ? [builderEmail] : []),
    ...(includeTeammate && teammateEmail && teammateEmail.toLowerCase() !== builderEmail?.toLowerCase()
      ? [teammateEmail]
      : []),
  ];

  // Any edit closes the confirm step, so you always confirm what is actually sent.
  function edit(patch: Partial<WinnerDraft>) {
    setDraft({ subject, body, includeTeammate, ...patch });
    setConfirming(false);
    setStatus(null);
  }

  return (
    <Section title="Winner email">
      <p className="adm-secondary">
        To <strong>{recipients.join(", ") || "nobody yet"}</strong>. Sent from Build Break. Replies go to you.
      </p>
      {teammateEmail ? (
        <Checkbox checked={includeTeammate} disabled={busy} onChange={(on) => edit({ includeTeammate: on })}>
          Also send to {teammateEmail}
        </Checkbox>
      ) : null}
      <Field label="Subject">
        <input
          className="adm-input"
          maxLength={150}
          disabled={busy}
          value={subject}
          onChange={(event) => edit({ subject: event.target.value })}
        />
      </Field>
      <Field label="Message" hint={'Blank line for a new paragraph, "- " for a list, **bold**'}>
        <textarea
          className="adm-input"
          rows={8}
          maxLength={5000}
          disabled={busy}
          value={body}
          onChange={(event) => edit({ body: event.target.value })}
        />
      </Field>
      {status ? <p role="status"><Status tone="ok">{status}</Status></p> : null}
      <ErrorText>{error}</ErrorText>
      {confirming ? (
        <Confirm
          busy={busy}
          action={`Yes, send to ${recipients.join(", ")}`}
          onCancel={() => setConfirming(false)}
          onConfirm={() =>
            void run(async () => {
              const result = await sendWinner({ submissionId: winner.id, subject, body, includeTeammate });
              setDraft(null);
              setConfirming(false);
              setStatus(
                result.dryRun
                  ? `Dry run logged for ${result.recipients.join(", ")}. No email left the app.`
                  : `Sent to ${result.recipients.join(", ")}. Winner notified is checked.`,
              );
            }, { fallback: "Couldn't confirm the send. Check Email > Delivery log before trying again." })
          }
        >
          Send &ldquo;{subject.trim()}&rdquo; to <strong>{recipients.join(", ")}</strong> now? This can&apos;t be undone.
        </Confirm>
      ) : (
        <div className="adm-row">
          <Button
            variant="primary"
            icon={Send}
            disabled={busy || recipients.length === 0 || !subject.trim() || !body.trim()}
            onClick={() => setConfirming(true)}
          >
            Send email
          </Button>
          <Button
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await sendTest({ subject, body });
                setStatus("Test email sent to your inbox.");
              }, { fallback: "Couldn't send the test email. Try again." })
            }
          >
            Send test to me
          </Button>
          <Button aria-expanded={showPreview} onClick={() => setShowPreview((open) => !open)}>
            {showPreview ? "Hide preview" : "Preview"}
          </Button>
        </div>
      )}
      {showPreview ? <WinnerEmailPreview subject={subject} body={body} /> : null}
    </Section>
  );
}

function WinnerEmailPreview({ subject, body }: { subject: string; body: string }) {
  const preview = useQuery(emailPreviewWinnerRef, { subject, body });
  if (preview === undefined) return <Loading />;
  // sandbox="" blocks scripts and navigation, so the preview can only be looked at.
  return <iframe className="adm-preview" title={"Preview: " + preview.subject} sandbox="" srcDoc={preview.html} />;
}
