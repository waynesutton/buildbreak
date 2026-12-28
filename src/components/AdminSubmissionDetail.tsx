import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import {
  Check,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleMinus,
  Clock,
  Crown,
  ExternalLink,
  FileText,
  Github,
  Keyboard,
  MessageSquare,
  Repeat2,
  Sparkles,
  ThumbsUp,
  Trophy,
} from "lucide-react";
import { mendCut, wasCut } from "../../convex/aiText";
import type { Check as EligibilityCheck } from "../../convex/eligibilityModel";
import type { AdminSubmission, AiReview, JudgeVoteSummary, SubmissionStatus } from "../lib/convexApi";
import {
  Button,
  Columns,
  Detail,
  ErrorText,
  External,
  Facts,
  Field,
  formatDate,
  LinkButton,
  Section,
  Status,
  useDraft,
} from "./AdminUi";
import { AdminVideo } from "./AdminVideo";
import { stackNames, weekLabel, XLink } from "./GalleryPages";

export type AiPick = {
  id: string;
  rationale: string | null;
  runnersUp: Array<{ id: string; title: string; score: number | null }>;
};

export function buildLogUrl(repoUrl: string): string {
  return repoUrl.replace(/\/+$/, "") + "/blob/HEAD/hackathon.md";
}

/** Contact rows for a builder and teammate. Winners use the same list. */
export function contactRows(person: {
  builderName: string;
  builderEmail: string | null;
  builderGithubLogin: string | null;
  xHandle: string | null;
  linkedinUrl: string | null;
  teammateName: string | null;
  teammateEmail: string | null;
  teammate: string | null;
  teammateLinkedinUrl: string | null;
}): Array<readonly [string, ReactNode]> {
  const mail = (email: string | null) => (email ? <a href={"mailto:" + email}>{email}</a> : null);
  return [
    ["Name", person.builderName],
    ["Email", mail(person.builderEmail) ?? "No email from sign-in"],
    [
      "GitHub",
      person.builderGithubLogin ? (
        <External href={"https://github.com/" + person.builderGithubLogin}>{person.builderGithubLogin}</External>
      ) : null,
    ],
    ["X", person.xHandle ? <XLink handle={person.xHandle} /> : null],
    ["LinkedIn", person.linkedinUrl ? <External href={person.linkedinUrl}>Profile</External> : null],
    ["Teammate", person.teammateName],
    ["Teammate email", mail(person.teammateEmail)],
    ["Teammate X", person.teammate ? <XLink handle={person.teammate} /> : null],
    [
      "Teammate LinkedIn",
      person.teammateLinkedinUrl ? <External href={person.teammateLinkedinUrl}>Profile</External> : null,
    ],
  ];
}

const MATCH = { repo: "repository", demo: "live URL", name: "builder and app name" } as const;

/** "Same repository and live URL as Kefi in Week 1 (approved)" */
function repeatText({ matches, title, weekId, status }: NonNullable<AdminSubmission["repeat"]>): string {
  const same = matches.map((kind) => MATCH[kind]);
  const list = same.length > 2 ? `${same.slice(0, -1).join(", ")}, and ${same.at(-1)}` : same.join(" and ");
  return `Same ${list} as ${title} in ${weekLabel(weekId)} (${status === "pending" ? "in review" : status})`;
}

export function RepeatStatus({ row }: { row: AdminSubmission }) {
  return row.repeat ? <Status icon={Repeat2}>Also in {weekLabel(row.repeat.weekId)}</Status> : null;
}

export function SubmissionDetail({
  row,
  status,
  review,
  vote,
  pick,
  weekId,
  busy,
  error,
  shortcuts,
  onShortcuts,
  onOpen,
  onBack,
  onClose,
  onDecide,
  onCheck,
  onRescan,
  onVote,
  onWinner,
}: {
  row: AdminSubmission;
  status: ReactNode;
  review: AiReview | undefined;
  vote: JudgeVoteSummary | undefined;
  pick: AiPick | null;
  weekId: string;
  busy: boolean;
  error: string | null;
  shortcuts: boolean;
  onShortcuts: (on: boolean) => void;
  onOpen: (id: string) => void;
  onBack?: () => void;
  onClose?: () => void;
  onDecide: (status: SubmissionStatus, reason?: string) => Promise<boolean>;
  onCheck: () => void;
  onRescan: () => void;
  onVote: (value: boolean, note?: string) => Promise<boolean>;
  onWinner: (kind: "weekly" | "grand", value: boolean) => void;
}) {
  return (
    <Detail
      title={row.title}
      status={
        <>
          {status}
          <RepeatStatus row={row} />
          {row.weeklyWinner ? <Status tone="ok" icon={Trophy}>{weekLabel(weekId)} winner</Status> : null}
          {row.grandWinner ? <Status tone="ok" icon={Crown}>Grand Prize</Status> : null}
        </>
      }
      tools={
        <div className="adm-keys">
          {shortcuts ? (
            <span aria-hidden="true">
              <span><kbd>J</kbd><kbd>K</kbd>move</span>
              <span><kbd>A</kbd>approve</span>
              <span><kbd>R</kbd>reject</span>
              <span><kbd>V</kbd>vote</span>
            </span>
          ) : null}
          <Button
            variant="quiet"
            icon={Keyboard}
            iconOnly
            onClick={() => onShortcuts(!shortcuts)}
          >
            {shortcuts ? "Turn keyboard shortcuts off" : "Turn keyboard shortcuts on"}
          </Button>
        </div>
      }
      onBack={onBack}
      onClose={onClose}
      actions={<Decision row={row} busy={busy} error={error} onDecide={onDecide} onWinner={onWinner} />}
    >
      <Columns>
        <>
          {pick ? (
            <section className="adm-pick" aria-label="AI recommended winner">
              <Sparkles aria-hidden="true" />
              <div>
                <strong>AI pick for {weekLabel(weekId)}</strong>
                {pick.rationale ? <p>{pick.rationale}</p> : null}
                {pick.runnersUp.length > 0 ? (
                  <p>
                    Runners-up:{" "}
                    {pick.runnersUp.map((entry, index) => (
                      <span key={entry.id}>
                        {index > 0 ? ", " : ""}
                        <button type="button" className="adm-link" onClick={() => onOpen(entry.id)}>{entry.title}</button>
                        {entry.score !== null ? ` ${entry.score}` : ""}
                      </span>
                    ))}
                  </p>
                ) : null}
              </div>
            </section>
          ) : null}
          {row.repeat ? (
            <p className="adm-secondary">
              {repeatText(row.repeat)}.{" "}
              <a href={`/admin?week=${row.repeat.weekId}&item=${row.repeat.id}`} target="_blank" rel="noreferrer">
                Open the {weekLabel(row.repeat.weekId)} entry
              </a>
            </p>
          ) : null}
          {row.screenshotUrl ? (
            <a className="adm-shot" href={row.screenshotUrl} target="_blank" rel="noreferrer">
              <img src={row.screenshotUrl} alt={`Image of ${row.title}`} />
            </a>
          ) : null}
          <p className="adm-lead">{row.summary}</p>
          <div className="adm-row">
            <LinkButton href={row.demoUrl} icon={ExternalLink}>Live app</LinkButton>
            <LinkButton href={row.repoUrl} icon={Github}>GitHub repo</LinkButton>
            {review?.hasHackathonMd ? (
              <LinkButton href={buildLogUrl(row.repoUrl)} icon={FileText}>Build log</LinkButton>
            ) : null}
          </div>
          {row.videoUrl ? <AdminVideo url={row.videoUrl} title={row.title} /> : null}
          {row.status === "rejected" ? (
            <Section title="Why rejected">
              <p className="adm-secondary">{row.rejectionReason || "No reason recorded."}</p>
            </Section>
          ) : null}
          <AiSection row={row} review={review} busy={busy} onRescan={onRescan} />
        </>
        <>
          <Eligibility row={row} onCheck={onCheck} />
          <JudgeSection id={row.id} vote={vote} busy={busy} onVote={onVote} />
          <Section title="Builder">
            <Facts
              rows={[
                ...contactRows(row),
                ["Built with", stackNames(row.stack).join(", ") || "Not given"],
                ["Added", formatDate(row.createdAt ?? row.updatedAt)],
                ["Updated", formatDate(row.updatedAt)],
              ]}
            />
          </Section>
        </>
      </Columns>
    </Detail>
  );
}

function Decision({ row, busy, error, onDecide, onWinner }: {
  row: AdminSubmission;
  busy: boolean;
  error: string | null;
  onDecide: (status: SubmissionStatus, reason?: string) => Promise<boolean>;
  onWinner: (kind: "weekly" | "grand", value: boolean) => void;
}) {
  const [draft, setDraft] = useDraft<string>(`reject:${row.id}`);
  const [editing, setEditing] = useState(draft !== null);
  // Leaving the form puts focus back on Reject instead of losing it.
  const [left, setLeft] = useState(false);
  const rejected = row.status === "rejected";
  const reason = draft ?? row.rejectionReason ?? "";

  function save(event: FormEvent) {
    event.preventDefault();
    const text = reason.trim();
    // Only spaces: clear them, so the browser asks for a reason next time.
    if (!text) return setDraft("");
    if (busy) return;
    void onDecide("rejected", text).then((ok) => {
      if (!ok) return;
      setDraft(null);
      setEditing(false);
    });
  }

  function cancel() {
    setDraft(null);
    setEditing(false);
    setLeft(true);
  }

  if (editing) {
    return (
      <form
        className="adm-stack"
        onSubmit={save}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          cancel();
        }}
      >
        <Field label="Why rejected" hint={`Only admins see this. ${reason.length} of 500`}>
          <textarea
            className="adm-input"
            rows={3}
            autoFocus
            required
            maxLength={500}
            disabled={busy}
            value={reason}
            onChange={(event) => setDraft(event.target.value)}
          />
        </Field>
        <ErrorText>{error}</ErrorText>
        <div className="adm-row">
          <Button type="submit" variant={rejected ? "primary" : "danger"} disabled={busy}>
            {busy ? "Saving…" : rejected ? "Save reason" : "Confirm rejection"}
          </Button>
          <Button disabled={busy} onClick={cancel}>Cancel</Button>
        </div>
      </form>
    );
  }

  const approved = row.status === "approved";
  return (
    <div className="adm-stack">
      <ErrorText>{error}</ErrorText>
      <div className="adm-row">
        {approved ? null : (
          <Button variant="primary" icon={Check} disabled={busy} onClick={() => void onDecide("approved")}>Approve</Button>
        )}
        {approved || row.weeklyWinner ? (
          <Button
            variant={row.weeklyWinner ? "on" : "primary"}
            icon={Trophy}
            disabled={busy}
            onClick={() => onWinner("weekly", !row.weeklyWinner)}
          >
            {row.weeklyWinner ? "Clear weekly winner" : "Pick as weekly winner"}
          </Button>
        ) : null}
        {approved || row.grandWinner ? (
          <Button
            variant={row.grandWinner ? "on" : "default"}
            icon={Crown}
            disabled={busy}
            onClick={() => onWinner("grand", !row.grandWinner)}
          >
            {row.grandWinner ? "Clear Grand Prize" : "Pick for Grand Prize"}
          </Button>
        ) : null}
        <Button data-shortcut="reject" autoFocus={left} disabled={busy} onClick={() => setEditing(true)}>
          {rejected ? (row.rejectionReason ? "Edit reason" : "Add reason") : "Reject"}
        </Button>
        {row.status !== "pending" ? (
          <Button disabled={busy} onClick={() => void onDecide("pending")}>Back to review</Button>
        ) : null}
      </div>
    </div>
  );
}

const CHECKS = [
  ["demo", "Live app"],
  ["repo", "Repository"],
  ["started", "Started"],
  ["log", "Build log"],
  ["duplicates", "Duplicates"],
  ["repeat", "Earlier weeks"],
  ["convex", "Convex"],
  ["partner", "Partners"],
] as const;

type CheckRow = Omit<EligibilityCheck, "key"> & { key: (typeof CHECKS)[number][0] };

const CHECK_STATE = {
  ok: ["ok", CircleCheck],
  flag: ["warn", CircleAlert],
  todo: ["warn", CircleDashed],
  note: ["neutral", CircleMinus],
} as const;

/** Every check in the same order on every entry, so a judge can compare them at a glance. */
function CheckList({ checks, duplicates, repeat }: {
  checks: Array<EligibilityCheck>;
  duplicates: Array<string>;
  repeat: AdminSubmission["repeat"];
}) {
  const all: Array<CheckRow> = [
    ...checks,
    ...(duplicates.length
      ? duplicates.map((text) => ({ key: "duplicates" as const, state: "flag" as const, text }))
      : [{ key: "duplicates" as const, state: "ok" as const, text: "No other entry uses these links" }]),
    repeat
      ? { key: "repeat", state: "note", text: repeatText(repeat) }
      : { key: "repeat", state: "ok", text: "Not in an earlier week" },
  ];
  const count = (state: CheckRow["state"]) => all.filter((check) => check.state === state).length;
  const flags = count("flag");
  const todo = count("todo");
  // Partners are a guide, so they never count toward the total.
  const passed = all.filter((check) => check.state === "ok" && check.key !== "partner").length;
  return (
    <>
      {flags ? (
        <Status tone="warn"><strong>{flags} {flags === 1 ? "problem" : "problems"} to look at</strong></Status>
      ) : todo ? (
        <Status tone="warn" icon={CircleDashed}>
          <strong>{todo} {todo === 1 ? "check" : "checks"} couldn’t finish</strong>
        </Status>
      ) : (
        <Status tone="ok"><strong>All {passed} checks passed</strong></Status>
      )}
      <Facts
        rows={CHECKS.map(([key, label]) => [
          label,
          <span className="adm-findings" key={key}>
            {all.filter((check) => check.key === key).map((check) => {
              const [tone, Icon] = CHECK_STATE[check.state];
              return (
                <span key={check.text} className={`adm-finding adm-tone-${tone}`}>
                  <Icon aria-hidden="true" />
                  <span>{check.text}</span>
                  {check.detail ? <small>{check.detail}</small> : null}
                </span>
              );
            })}
          </span>,
        ] as const)}
      />
    </>
  );
}

function Eligibility({ row, onCheck }: { row: AdminSubmission; onCheck: () => void }) {
  const scan = row.eligibility;
  const result = scan?.result;
  const flags = [...row.duplicates, ...(result?.flags ?? [])];
  const incomplete = result?.incomplete ?? [];
  const pending = scan !== undefined && !result;
  const queuedAt = scan?.queuedAt;
  const [late, setLate] = useState(false);
  useEffect(() => {
    setLate(false);
    if (!pending || queuedAt === undefined) return;
    const timer = setTimeout(() => setLate(true), queuedAt + 600000 - Date.now());
    return () => clearTimeout(timer);
  }, [pending, queuedAt]);

  return (
    <Section
      title="Eligibility"
      action={!pending || late ? (
        <Button variant="quiet" onClick={onCheck}>{scan ? "Recheck" : "Check now"}</Button>
      ) : null}
    >
      {result?.checks ? (
        <CheckList checks={result.checks} duplicates={row.duplicates} repeat={row.repeat} />
      ) : flags.length === 0 && incomplete.length === 0 ? (
        result ? (
          <Status tone="ok">No flags found</Status>
        ) : pending ? (
          <Status icon={Clock}>{late ? "Check is taking too long" : "Checking…"}</Status>
        ) : (
          <Status icon={CircleDashed}>Not checked yet</Status>
        )
      ) : null}
      {result?.checks ? null : (
        <>
          {flags.map((flag) => <Status key={flag} tone="warn" icon={CircleAlert}>{flag}</Status>)}
          {incomplete.map((issue) => <Status key={issue} tone="warn" icon={CircleDashed}>{issue}</Status>)}
          {result?.evidence.length ? <p className="adm-muted">{result.evidence.join(", ")}</p> : null}
          {result ? <p className="adm-muted">Checked under the old rules. Recheck for the full list.</p> : null}
        </>
      )}
      {scan?.finishedAt ? <p className="adm-muted">Checked {formatDate(scan.finishedAt)}</p> : null}
    </Section>
  );
}

const CRITERIA = [
  ["stack", "Stack and Convex"],
  ["idea", "Idea and originality"],
  ["submission", "Submission and log"],
  ["quality", "Quality and polish"],
] as const;

function AiSection({ row, review, busy, onRescan }: {
  row: AdminSubmission;
  review: AiReview | undefined;
  busy: boolean;
  onRescan: () => void;
}) {
  const running = review?.status === "queued" || review?.status === "running";
  const done = review?.status === "completed";
  const stale = done && review.scannedSubmissionUpdatedAt < row.updatedAt;
  const cut = done && [
    review.summary ?? "",
    ...review.redFlags,
    ...review.strengths,
    ...CRITERIA.map(([key]) => review.criteriaScores?.[key].reason ?? ""),
  ].some(wasCut);
  return (
    <Section
      title={done && review.overallScore !== null ? `AI review, ${review.overallScore} of 10` : "AI review"}
      action={running ? null : (
        <Button variant="quiet" disabled={busy} onClick={onRescan}>
          {done ? "Rescan" : review?.status === "failed" ? "Try again" : "Scan with AI"}
        </Button>
      )}
    >
      {running ? <Status icon={Clock}>{review.status === "queued" ? "Waiting to scan" : "Scanning…"}</Status> : null}
      {review?.status === "failed" ? <ErrorText>{review.error ?? "The scan failed."}</ErrorText> : null}
      {review === undefined ? <p className="adm-muted">Not scored yet.</p> : null}
      {done ? (
        <>
          {cut ? <p className="adm-muted">Some text was shortened when this was scanned. Rescan for the full review.</p> : null}
          {stale ? <Status tone="warn">The builder edited this entry after the scan</Status> : null}
          {review.summary ? <p className="adm-secondary">{mendCut(review.summary)}</p> : null}
          {review.criteriaScores ? (
            <ul className="adm-rubric">
              {CRITERIA.map(([key, label]) => {
                const item = review.criteriaScores![key];
                return (
                  <li key={key}>
                    <span>{label}</span>
                    <span className="adm-score">{item.score}<span className="adm-sr"> of 10</span></span>
                    <i aria-hidden="true"><b style={{ width: `${item.score * 10}%` }} /></i>
                    <p>{mendCut(item.reason)}</p>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {review.redFlags.map((flag) => <Status key={flag} tone="warn">{mendCut(flag)}</Status>)}
          {review.claimedButUnverified.length > 0 ? (
            <Status tone="warn">Claimed but not found: {stackNames(review.claimedButUnverified).join(", ")}</Status>
          ) : null}
          <Facts
            rows={[
              [
                "Verified",
                review.verifiedPartners
                  .map((p) => `${stackNames([p.id])[0] ?? p.id} (${p.kind === "build_tooling" ? "tooling" : "code"})`)
                  .join(", "),
              ],
              ["Strengths", review.strengths.map((text) => mendCut(text).replace(/\.$/, "")).join(". ")],
              ["Scanned", formatDate(review.scannedAt)],
            ]}
          />
        </>
      ) : null}
    </Section>
  );
}

function JudgeSection({ id, vote, busy, onVote }: {
  id: string;
  vote: JudgeVoteSummary | undefined;
  busy: boolean;
  onVote: (value: boolean, note?: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useDraft<string>(`note:${id}`);
  const [editing, setEditing] = useState(draft !== null);
  const note = draft ?? vote?.myNote ?? "";
  return (
    <Section title="Judges">
      <div className="adm-row">
        <Button
          variant={vote?.myVote ? "on" : "default"}
          icon={ThumbsUp}
          disabled={busy}
          onClick={() => void onVote(!vote?.myVote, vote?.myNote ?? undefined)}
        >
          {vote?.myVote ? "Voted" : "Vote"} {vote?.count ?? 0}
        </Button>
        {editing ? null : (
          <Button icon={MessageSquare} onClick={() => setEditing(true)}>{vote?.myNote ? "Edit note" : "Add note"}</Button>
        )}
      </div>
      {editing ? (
        <form
          className="adm-stack"
          onSubmit={(event) => {
            event.preventDefault();
            void onVote(true, note).then((ok) => {
              if (!ok) return;
              setDraft(null);
              setEditing(false);
            });
          }}
        >
          <Field label="Private note for judges" hint="Saving also casts your vote">
            <textarea
              className="adm-input"
              rows={3}
              autoFocus
              maxLength={400}
              value={note}
              onChange={(event) => setDraft(event.target.value)}
            />
          </Field>
          <div className="adm-row">
            <Button type="submit" variant="primary" disabled={busy}>Save note</Button>
            <Button onClick={() => { setDraft(null); setEditing(false); }}>Cancel</Button>
          </div>
        </form>
      ) : null}
      {vote?.voters.length ? (
        <ul className="adm-voters" aria-label="Who voted">
          {vote.voters.map((voter) => (
            <li key={voter.judgeId}>
              <strong>{voter.name}{voter.isYou ? <span className="adm-muted"> (you)</span> : null}</strong>
              <span className="adm-muted">{formatDate(voter.votedAt)}</span>
              {voter.note ? <p>{voter.note}</p> : null}
            </li>
          ))}
        </ul>
      ) : <p className="adm-muted">No votes yet.</p>}
    </Section>
  );
}
