import { useState } from "react";
import { Check } from "lucide-react";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { LoadingLine, XLink, stackNames, weekLabel } from "./GalleryPages";
import {
  emailPreviewWinnerRef,
  emailSendWinnerRef,
  emailSendWinnerTestRef,
  judgingListWinnersRef,
  judgingSetWinnerPublishedRef,
  judgingUpdateFulfillmentRef,
  type AdminWinnerSlot,
} from "../lib/convexApi";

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

function downloadWinnersCsv(slots: Array<AdminWinnerSlot>) {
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
    "Ops Notes",
  ];
  const rows = slots
    .filter((s) => s.winner !== null)
    .map((s) => {
      const w = s.winner!;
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
        w.fulfillment.convexPrizeSentAt ? "Yes" : "No",
        w.fulfillment.partnerCreditsSentAt ? "Yes" : "No",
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

export function AdminWinners({
  isSuperAdmin,
  onOpenEmail,
}: {
  isSuperAdmin: boolean;
  onOpenEmail: () => void;
}) {
  const slots = useQuery(judgingListWinnersRef, {});
  const setPublished = useMutation(judgingSetWinnerPublishedRef);
  const updateFulfillment = useMutation(judgingUpdateFulfillmentRef);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (slots === undefined) return <LoadingLine />;

  const pickedCount = slots.filter((s) => s.winner !== null).length;
  const publishedCount = slots.filter((s) => s.winner !== null && s.published).length;

  async function copyText(text: string, message: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(message);
      setError(null);
    } catch {
      setError("Could not copy to clipboard.");
    }
  }

  async function run(action: () => Promise<null>) {
    setError(null);
    try {
      await action();
    } catch (cause) {
      console.error("Winner update failed:", cause);
      setError(cause instanceof Error ? cause.message : "Could not save change.");
    }
  }

  return (
    <div className="winners-admin">
      <div className="winners-admin-bar">
        <p className="auth-muted">
          {pickedCount} of {slots.length} winner slots picked · {publishedCount} published on{" "}
          <a href="/gallery" className="footer-link">/gallery</a>. Unpublished picks stay private to
          admins.
        </p>
        <div className="admin-actions">
          <button
            type="button"
            className="auth-button"
            disabled={pickedCount === 0}
            onClick={() => downloadWinnersCsv(slots)}
          >
            Export winners CSV
          </button>
          <button
            type="button"
            className="auth-button"
            disabled={pickedCount === 0}
            onClick={() => {
              const all = slots
                .filter((s) => s.winner !== null)
                .map(formatHandoffText)
                .join("\n\n---\n\n");
              void copyText(all, "Copied all picked winners to clipboard.");
            }}
          >
            Copy all partner sheets
          </button>
        </div>
      </div>

      {notice ? <p className="submit-saved" role="status">{notice}</p> : null}
      {error ? <p className="form-error" role="alert">{error}</p> : null}

      <div className="winners-admin-grid">
        {slots.map((slot) => (
          <WinnerSlotCard
            key={slot.slotKey}
            slot={slot}
            isSuperAdmin={isSuperAdmin}
            onCopy={() =>
              void copyText(
                formatHandoffText(slot),
                `Copied ${slotTitle(slot.slotKey)} handoff sheet.`,
              )
            }
            onTogglePublish={() =>
              void run(() =>
                setPublished({ slotKey: slot.slotKey, published: !slot.published }),
              )
            }
            onUpdateFulfillment={(patch) => {
              if (!slot.winner) return;
              void run(() =>
                updateFulfillment({ submissionId: slot.winner!.id, ...patch }),
              );
            }}
            onOpenEmail={onOpenEmail}
          />
        ))}
      </div>
    </div>
  );
}

function WinnerSlotCard({
  slot,
  isSuperAdmin,
  onCopy,
  onTogglePublish,
  onUpdateFulfillment,
  onOpenEmail,
}: {
  slot: AdminWinnerSlot;
  isSuperAdmin: boolean;
  onCopy: () => void;
  onTogglePublish: () => void;
  onUpdateFulfillment: (patch: {
    winnerNotified?: boolean;
    convexPrizeSent?: boolean;
    partnerCreditsSent?: boolean;
    opsNotes?: string;
  }) => void;
  onOpenEmail: () => void;
}) {
  const w = slot.winner;
  const [notes, setNotes] = useState(w?.fulfillment.opsNotes ?? "");
  const [notesDirty, setNotesDirty] = useState(false);
  const [showEmailComposer, setShowEmailComposer] = useState(false);

  return (
    <section className={"winner-slot-card" + (w ? " winner-slot-picked" : "")}>
      <div className="winner-slot-head">
        <div>
          <span className={"status-chip " + (w ? "status-winner" : "status-pending")}>
            {slotTitle(slot.slotKey)}
          </span>
          {w ? (
            <h2 className="winner-slot-title">{w.title}</h2>
          ) : (
            <p className="auth-muted" style={{ marginTop: 6 }}>No winner picked yet.</p>
          )}
        </div>
        {w ? (
          isSuperAdmin ? (
            <button
              type="button"
              className={"auth-button" + (slot.published ? " auth-button-primary" : "")}
              aria-pressed={slot.published}
              onClick={onTogglePublish}
            >
              {slot.published ? "Published on /gallery" : "Publish to /gallery"}
            </button>
          ) : (
            <span className={"status-chip " + (slot.published ? "status-approved" : "status-pending")}>
              {slot.published ? "published" : "private"}
            </span>
          )
        ) : null}
      </div>

      {w ? (
        <>
          <p className="gallery-card-summary">{w.summary}</p>
          <p className="gallery-card-links">
            <a href={w.demoUrl} target="_blank" rel="noreferrer">Live app</a>
            <a href={w.repoUrl} target="_blank" rel="noreferrer">GitHub repo</a>
            {w.hasHackathonMd ? (
              <a
                href={w.repoUrl.replace(/\/+$/, "") + "/blob/HEAD/hackathon.md"}
                target="_blank"
                rel="noreferrer"
              >
                hackathon.md
              </a>
            ) : null}
          </p>
          <p className="auth-muted">
            Stack: {stackNames(w.stack).join(", ") || "not given"}
            {w.aiScore !== null ? ` · AI ${w.aiScore}/10` : ""}
          </p>
          {w.verifiedPartners.length > 0 ? (
            <p className="auth-muted">
              Verified in code: {stackNames(w.verifiedPartners).join(", ")}
            </p>
          ) : null}

          <div className="winner-contact-box">
            <p className="winner-contact-line">
              <span>Builder</span>
              <strong>{w.builderName}</strong>
            </p>
            <p className="winner-contact-line">
              <span>Email</span>
              {w.builderEmail ? (
                <a href={"mailto:" + w.builderEmail}>{w.builderEmail}</a>
              ) : (
                <span>no email from sign-in</span>
              )}
            </p>
            {w.builderGithubLogin ? (
              <p className="winner-contact-line">
                <span>GitHub</span>
                <a
                  href={"https://github.com/" + w.builderGithubLogin}
                  target="_blank"
                  rel="noreferrer"
                >
                  {w.builderGithubLogin}
                </a>
              </p>
            ) : null}
            {w.xHandle ? (
              <p className="winner-contact-line">
                <span>X</span>
                <XLink handle={w.xHandle} />
              </p>
            ) : null}
            {w.linkedinUrl ? (
              <p className="winner-contact-line">
                <span>LinkedIn</span>
                <a href={w.linkedinUrl} target="_blank" rel="noreferrer">Profile</a>
              </p>
            ) : null}
            {w.teammateName ? (
              <>
                <p className="winner-contact-line winner-contact-divider">
                  <span>Teammate</span>
                  <strong>{w.teammateName}</strong>
                </p>
                {w.teammateEmail ? (
                  <p className="winner-contact-line">
                    <span>Teammate Email</span>
                    <a href={"mailto:" + w.teammateEmail}>{w.teammateEmail}</a>
                  </p>
                ) : null}
                {w.teammate ? (
                  <p className="winner-contact-line">
                    <span>Teammate X</span>
                    <XLink handle={w.teammate} />
                  </p>
                ) : null}
                {w.teammateLinkedinUrl ? (
                  <p className="winner-contact-line">
                    <span>Teammate LinkedIn</span>
                    <a href={w.teammateLinkedinUrl} target="_blank" rel="noreferrer">Profile</a>
                  </p>
                ) : null}
              </>
            ) : null}
          </div>

          <div className="winner-fulfillment">
            <FulfillmentCheckbox
              label="Winner notified"
              checked={w.fulfillment.winnerNotifiedAt !== null}
              onChange={(checked) => onUpdateFulfillment({ winnerNotified: checked })}
            />
            <FulfillmentCheckbox
              label="Convex prize sent"
              checked={w.fulfillment.convexPrizeSentAt !== null}
              onChange={(checked) => onUpdateFulfillment({ convexPrizeSent: checked })}
            />
            <FulfillmentCheckbox
              label="Partner credits sent"
              checked={w.fulfillment.partnerCreditsSentAt !== null}
              onChange={(checked) => onUpdateFulfillment({ partnerCreditsSent: checked })}
            />
          </div>

          <div className="winner-notes-row">
            <input
              type="text"
              className="field-input"
              placeholder="Internal prize ops notes (e.g. sent Firecrawl + Instabox codes)"
              value={notesDirty ? notes : w.fulfillment.opsNotes}
              onChange={(e) => {
                setNotes(e.target.value);
                setNotesDirty(true);
              }}
            />
            {notesDirty ? (
              <button
                type="button"
                className="auth-button"
                onClick={() => {
                  onUpdateFulfillment({ opsNotes: notes });
                  setNotesDirty(false);
                }}
              >
                Save note
              </button>
            ) : null}
          </div>

          <div className="admin-actions">
            {isSuperAdmin && (w.builderEmail || w.teammateEmail) ? (
              <button
                type="button"
                className="auth-button auth-button-primary"
                onClick={() => setShowEmailComposer((open) => !open)}
              >
                {showEmailComposer ? "Close winner email" : "Send winner email"}
              </button>
            ) : null}
            <button type="button" className="auth-button" onClick={onCopy}>
              Copy partner handoff
            </button>
            {isSuperAdmin ? (
              <button type="button" className="auth-button" onClick={onOpenEmail}>
                Link in Admin &gt; Email
              </button>
            ) : null}
            {w.builderEmail ? (
              <a
                className="auth-button"
                href={
                  "mailto:" +
                  encodeURIComponent(w.builderEmail) +
                  (w.teammateEmail ? "," + encodeURIComponent(w.teammateEmail) : "") +
                  "?subject=" +
                  encodeURIComponent(`Build Break ${slotTitle(slot.slotKey)}: ${w.title}`)
                }
              >
                Open in mail app
              </a>
            ) : null}
          </div>

          {isSuperAdmin && showEmailComposer ? (
            <WinnerEmailComposer
              slotKey={slot.slotKey}
              submissionId={w.id}
              appTitle={w.title}
              builderName={w.builderName}
              builderEmail={w.builderEmail}
              teammateName={w.teammateName}
              teammateEmail={w.teammateEmail}
            />
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function WinnerEmailComposer({
  slotKey,
  submissionId,
  appTitle,
  builderName,
  builderEmail,
  teammateName,
  teammateEmail,
}: {
  slotKey: string;
  submissionId: string;
  appTitle: string;
  builderName: string;
  builderEmail: string | null;
  teammateName: string | null;
  teammateEmail: string | null;
}) {
  const prizeName = slotKey === "grand" ? "Grand Prize" : weekLabel(slotKey);
  const greeting = teammateName ? `${builderName} and ${teammateName}` : builderName;
  const [subject, setSubject] = useState(`You won Build Break ${prizeName}!`);
  const [body, setBody] = useState(
    [
      `Congrats ${greeting}!`,
      `Your project **${appTitle}** was selected as the Build Break ${prizeName} winner.`,
      "Reply directly to this email so we can coordinate your prize and partner credits.",
    ].join("\n\n"),
  );
  const [includeTeammate, setIncludeTeammate] = useState(Boolean(teammateEmail));
  const [showPreview, setShowPreview] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const sendTest = useMutation(emailSendWinnerTestRef);
  const sendWinner = useMutation(emailSendWinnerRef);

  const recipients = [
    ...(builderEmail ? [builderEmail] : []),
    ...(includeTeammate && teammateEmail && teammateEmail.toLowerCase() !== builderEmail?.toLowerCase()
      ? [teammateEmail]
      : []),
  ];

  async function handleTest() {
    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      await sendTest({ subject, body });
      setStatus("Test email sent to your inbox.");
    } catch (cause) {
      setError(cause instanceof ConvexError ? String(cause.data) : "Could not send test email.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSend() {
    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      const result = await sendWinner({
        submissionId,
        subject,
        body,
        includeTeammate,
      });
      setConfirming(false);
      setStatus(
        result.dryRun
          ? `Dry run logged for ${result.recipients.join(", ")}. No email left the app.`
          : `Sent to ${result.recipients.join(", ")}. Winner notified checked.`,
      );
    } catch (cause) {
      setError(cause instanceof ConvexError ? String(cause.data) : "Could not send winner email.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="email-form" style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid #2c2c4d" }}>
      <p className="auth-muted">
        To: <strong>{recipients.join(", ") || "no recipient email"}</strong> (sent via Resend from Build Break, replies go to you).
      </p>
      {teammateEmail ? (
        <label className="checkbox-row">
          <input
            className="checkbox-native"
            type="checkbox"
            checked={includeTeammate}
            onChange={(e) => {
              setIncludeTeammate(e.target.checked);
              setConfirming(false);
            }}
          />
          <span className={`checkbox-box ${includeTeammate ? "checked" : ""}`} aria-hidden="true">
            {includeTeammate ? <Check size={12} strokeWidth={3} /> : null}
          </span>
          <span className="checkbox-text">Also send to teammate ({teammateEmail})</span>
        </label>
      ) : null}

      <label className="field-group">
        <span className="field-label">Subject</span>
        <input
          className="field-input"
          maxLength={150}
          value={subject}
          onChange={(e) => {
            setSubject(e.target.value);
            setConfirming(false);
          }}
        />
      </label>

      <label className="field-group">
        <span className="field-label">
          Message · blank line for a new paragraph, "- " for a list, **bold**, links as https://
        </span>
        <textarea
          className="field-input field-textarea"
          rows={6}
          maxLength={5000}
          value={body}
          onChange={(e) => {
            setBody(e.target.value);
            setConfirming(false);
          }}
        />
      </label>

      {status ? <p className="submit-saved" role="status">{status}</p> : null}
      {error ? <p className="form-error" role="alert">{error}</p> : null}

      <div className="admin-actions">
        <button type="button" className="auth-button" onClick={() => setShowPreview((v) => !v)}>
          {showPreview ? "Hide preview" : "Preview"}
        </button>
        <button type="button" className="auth-button" disabled={busy} onClick={() => void handleTest()}>
          Send test to me
        </button>
        {!confirming ? (
          <button
            type="button"
            className="auth-button auth-button-primary"
            disabled={busy || recipients.length === 0}
            onClick={() => setConfirming(true)}
          >
            Send email
          </button>
        ) : null}
      </div>

      {confirming ? (
        <div className="admin-actions email-confirm" role="group" aria-label="Confirm winner email send">
          <span className="auth-muted">
            Double check: send &ldquo;{subject.trim()}&rdquo; to <strong>{recipients.join(", ")}</strong> now? This can&apos;t be undone.
          </span>
          <button
            type="button"
            className="auth-button auth-button-primary"
            disabled={busy}
            onClick={() => void handleSend()}
          >
            {busy ? "Sending…" : `Yes, send to ${recipients.join(", ")}`}
          </button>
          <button type="button" className="auth-button" disabled={busy} onClick={() => setConfirming(false)}>
            Not yet
          </button>
        </div>
      ) : null}

      {showPreview ? <WinnerEmailPreview subject={subject} body={body} /> : null}
    </div>
  );
}

function WinnerEmailPreview({ subject, body }: { subject: string; body: string }) {
  const preview = useQuery(emailPreviewWinnerRef, { subject, body });
  if (preview === undefined) return <LoadingLine />;
  return <iframe className="email-preview" title={"Preview: " + preview.subject} sandbox="" srcDoc={preview.html} />;
}

function FulfillmentCheckbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="checkbox-row">
      <input
        className="checkbox-native"
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className={`checkbox-box ${checked ? "checked" : ""}`} aria-hidden="true">
        {checked ? <Check size={12} strokeWidth={3} /> : null}
      </span>
      <span className="checkbox-text">{label}</span>
    </label>
  );
}
