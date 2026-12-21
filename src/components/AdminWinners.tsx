import { useState } from "react";
import { Check } from "lucide-react";
import { useMutation, useQuery } from "convex/react";
import { LoadingLine, XLink, stackNames, weekLabel } from "./GalleryPages";
import {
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
                Email directly
              </a>
            ) : null}
          </div>
        </>
      ) : null}
    </section>
  );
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
