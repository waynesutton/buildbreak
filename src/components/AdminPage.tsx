import { lazy, Suspense, type ReactNode, useEffect, useState } from "react";
import { Check } from "lucide-react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  LoadingLine,
  STATUS_LABEL,
  SubPage,
  XLink,
  latestStartedWeekId,
  useWeekClock,
  weekLabel,
  stackNames,
} from "./GalleryPages";
import { AdminEmail } from "./AdminEmail";
import { AdminWinners } from "./AdminWinners";
import { SCHEDULE_WEEKS } from "../data/schedule";
import {
  autoApprovalRef,
  setAutoApprovalRef,
  adminCheckEligibilityRef,
  adminListSubmissionsRef,
  adminListUsersRef,
  adminSetAdminRef,
  adminSetSubmissionStatusRef,
  adminSetWinnerRef,
  judgingRegenerateWeekPickRef,
  judgingRescanSubmissionRef,
  judgingStartWeekScanRef,
  judgingToggleVoteRef,
  judgingWeekDataRef,
  meRef,
  weekWindowsRef,
  type AdminSubmission,
  type AdminUser,
  type AiReview,
  type JudgeVoteSummary,
  type SubmissionStatus,
} from "../lib/convexApi";

const AdminPrizes = lazy(() => import("./AdminPrizes").then(module => ({ default: module.AdminPrizes })));

type AdminTab = "submissions" | "winners" | "users" | "email" | "prizes";

const TAB_LABEL: Record<AdminTab, string> = {
  submissions: "Submissions",
  winners: "Winners",
  users: "Users",
  email: "Email",
  prizes: "Prizes",
};

function formatDate(ms: number): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(ms));
}

/** Review queue, winner picks and the user list. The server checks admin on every call. */
export function AdminPage({ convexConnected }: { convexConnected: boolean }) {
  return (
    <SubPage title="Admin" convexConnected={convexConnected}>
      <AdminBody />
    </SubPage>
  );
}

function AdminBody() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(meRef, isAuthenticated ? {} : "skip");
  const [tab, setTab] = useState<AdminTab>("submissions");

  if (isLoading) return <LoadingLine />;
  if (!isAuthenticated) return <p className="sub-empty">Log in to open the admin section.</p>;
  if (me === undefined) return <LoadingLine />;
  if (!me?.isAdmin) {
    return <p className="sub-empty">This section is for Build Break admins and judges.</p>;
  }

  return (
    <>
      <div className="week-tabs" role="tablist" aria-label="Admin sections">
        {/* Email, perks and admin roles are for super admins. The server enforces it too. */}
        {(me.isSuperAdmin
          ? (["submissions", "winners", "users", "email", "prizes"] as const)
          : (["submissions", "winners", "users"] as const)
        ).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={"week-tab" + (tab === key ? " week-tab-active" : "")}
            onClick={() => setTab(key)}
          >
            {TAB_LABEL[key]}
          </button>
        ))}
      </div>
      {tab === "submissions" ? (
        <AdminSubmissions canConfigure={me.isSuperAdmin} />
      ) : tab === "winners" ? (
        <AdminWinners isSuperAdmin={me.isSuperAdmin} onOpenEmail={() => setTab("email")} />
      ) : tab === "prizes" && me.isSuperAdmin ? (
        <Suspense fallback={<p>Loading prizes…</p>}>
          <AdminPrizes />
        </Suspense>
      ) : tab === "email" && me.isSuperAdmin ? (
        <AdminEmail />
      ) : (
        <AdminUsers canManage={me.isSuperAdmin} />
      )}
    </>
  );
}

const filters = [
  ["all", "All"],
  ["pending", "Review"],
  ["flagged", "Flagged"],
  ["incomplete", "Incomplete"],
  ["approved", "Approved"],
  ["rejected", "Rejected"],
] as const;

type Filter = (typeof filters)[number][0];

function matches(row: AdminSubmission, filter: Filter) {
  if (filter === "flagged") {
    return row.status === "pending" && !!(row.duplicates.length || row.eligibility?.result?.flags.length);
  }
  if (filter === "incomplete") {
    return row.status === "pending" && !!row.eligibility?.result?.incomplete.length;
  }
  return filter === "all" || row.status === filter;
}

type ViewMode = "cards" | "queue";
type SortMode = "ai" | "votes" | "newest";

function AdminSubmissions({ canConfigure }: { canConfigure: boolean }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [sortMode, setSortMode] = useState<SortMode>("ai");
  const [selectedQueueId, setSelectedQueueId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const windows = useQuery(weekWindowsRef, {});
  const now = useWeekClock(windows);
  const [picked, setPicked] = useState<string | null>(null);
  const weekId = picked ?? (windows ? latestStartedWeekId(windows, now) : null);
  const enabled = useQuery(autoApprovalRef, weekId ? { weekId } : "skip");
  const setAutoApproval = useMutation(setAutoApprovalRef);
  const open = windows?.weeks.some(w => w.weekId === weekId && now >= w.opensAt && now < w.closesAt);
  const rows = useQuery(adminListSubmissionsRef, weekId ? { weekId } : "skip");
  const judging = useQuery(judgingWeekDataRef, weekId ? { weekId } : "skip");
  const setStatus = useMutation(adminSetSubmissionStatusRef);
  const check = useMutation(adminCheckEligibilityRef);
  const setWinner = useMutation(adminSetWinnerRef);
  const startAiScan = useMutation(judgingStartWeekScanRef);
  const rescanAi = useMutation(judgingRescanSubmissionRef);
  const regenerateAiPick = useMutation(judgingRegenerateWeekPickRef);
  const toggleVote = useMutation(judgingToggleVoteRef);
  const [error, setError] = useState<string | null>(null);
  const [scanMessage, setScanMessage] = useState<string | null>(null);

  if (!windows || weekId === null) return <LoadingLine />;

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
    } catch (cause) {
      console.error("Admin action failed:", cause);
      setError(cause instanceof Error ? cause.message : "Couldn't save that change. Try again.");
    }
  }

  function statusButton(row: AdminSubmission, status: SubmissionStatus, label: string) {
    if (row.status === status) return null;
    return (
      <button
        type="button"
        className="auth-button"
        onClick={() => void run(() => setStatus({ id: row.id, status }))}
      >
        {label}
      </button>
    );
  }

  const reviewById = new Map((judging?.reviews ?? []).map((r) => [r.submissionId, r]));
  const voteById = new Map((judging?.votes ?? []).map((v) => [v.submissionId, v]));
  const rowById = new Map((rows ?? []).map((r) => [r.id, r]));

  const unchecked = rows?.filter(row => row.status === "pending" && !row.eligibility).length;
  const term = search.trim().toLowerCase();
  const filtered = rows?.filter((row) => {
    if (!matches(row, filter)) return false;
    return filter !== "rejected" || !term || row.rejectionReason?.toLowerCase().includes(term);
  });

  const visible = filtered ? [...filtered].sort((a, b) => {
    if (sortMode === "ai") {
      const aScore = reviewById.get(a.id)?.overallScore ?? -1;
      const bScore = reviewById.get(b.id)?.overallScore ?? -1;
      if (bScore !== aScore) return bScore - aScore;
    } else if (sortMode === "votes") {
      const aVotes = voteById.get(a.id)?.count ?? 0;
      const bVotes = voteById.get(b.id)?.count ?? 0;
      if (bVotes !== aVotes) return bVotes - aVotes;
    }
    return b.updatedAt - a.updatedAt;
  }) : undefined;

  const activeQueueRow =
    visible && visible.length > 0
      ? (visible.find((r) => r.id === selectedQueueId) ?? visible[0])
      : null;

  const aiRunningCount = (judging?.reviews ?? []).filter(
    (r) => r.status === "queued" || r.status === "running",
  ).length;
  const recommendedRow = judging?.summary?.recommendedSubmissionId
    ? (rowById.get(judging.summary.recommendedSubmissionId) ?? null)
    : null;
  const runnerUpRows = (judging?.summary?.runnerUpIds ?? [])
    .map((id) => rowById.get(id))
    .filter((r): r is AdminSubmission => r !== undefined);

  return (
    <>
      <div className="week-tabs" role="tablist" aria-label="Weeks">
        {SCHEDULE_WEEKS.map((week) => (
          <button
            key={week.id}
            type="button"
            role="tab"
            aria-selected={week.id === weekId}
            className={"week-tab" + (week.id === weekId ? " week-tab-active" : "")}
            onClick={() => {
              setPicked(week.id);
              setSearch("");
              setError(null);
            }}
          >
            {week.label}
          </button>
        ))}
      </div>

      {open && enabled !== undefined && (
        <section className="eligibility-review" aria-label="Gallery auto-approval">
          <div className="admin-actions">
            <strong>Auto-approve · {weekLabel(weekId)}</strong>
            <span>{enabled ? "On" : "Off"}</span>
            {canConfigure && (
              <button type="button" className="auth-button"
                onClick={() => void run(() => setAutoApproval({ weekId, enabled: !enabled }))}>
                {enabled ? "Turn off" : "Turn on for this week"}
              </button>
            )}
          </div>
          New submissions and edits can go live after a clean scan. Flagged, incomplete and duplicate entries stay in review.
        </section>
      )}

      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {scanMessage ? <p className="submit-saved" role="status">{scanMessage}</p> : null}

      <div className="judging-toolbar">
        <div className="week-tabs" role="group" aria-label="View mode">
          <button
            type="button"
            aria-pressed={viewMode === "cards"}
            className={"week-tab" + (viewMode === "cards" ? " week-tab-active" : "")}
            onClick={() => setViewMode("cards")}
          >
            Cards view
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "queue"}
            className={"week-tab" + (viewMode === "queue" ? " week-tab-active" : "")}
            onClick={() => setViewMode("queue")}
          >
            Queue view
          </button>
        </div>
        <div className="week-tabs" role="group" aria-label="Sort order">
          {([
            ["ai", "AI Rank"],
            ["votes", "Judge Votes"],
            ["newest", "Newest"],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={sortMode === key}
              className={"week-tab" + (sortMode === key ? " week-tab-active" : "")}
              onClick={() => setSortMode(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="admin-actions">
          <button
            type="button"
            className="auth-button auth-button-primary"
            disabled={aiRunningCount > 0}
            onClick={() =>
              void run(async () => {
                const res = await startAiScan({ weekId });
                setScanMessage(
                  res.queued > 0
                    ? `Queued ${res.queued} ${res.queued === 1 ? "submission" : "submissions"} for AI scan.`
                    : "All submissions are already scanned; refreshing AI winner pick.",
                );
              })
            }
          >
            {aiRunningCount > 0
              ? `Scanning ${aiRunningCount}…`
              : `Run AI Scan (${weekLabel(weekId)})`}
          </button>
          {(judging?.reviews.length ?? 0) > 0 ? (
            <button
              type="button"
              className="auth-button"
              onClick={() =>
                void run(async () => {
                  await regenerateAiPick({ weekId });
                  setScanMessage("Refreshing week-level AI winner pick.");
                })
              }
            >
              Re-run AI Pick
            </button>
          ) : null}
        </div>
      </div>

      {recommendedRow && judging?.summary ? (
        <section className="ai-pick-banner" aria-label="AI recommended winner">
          <div className="ai-pick-head">
            <div className="ai-pick-title-row">
              <span className="status-chip status-approved">AI recommended winner</span>
              <strong>{recommendedRow.title}</strong>
              {reviewById.get(recommendedRow.id)?.overallScore !== null &&
              reviewById.get(recommendedRow.id)?.overallScore !== undefined ? (
                <span className="status-chip status-winner">
                  AI {reviewById.get(recommendedRow.id)!.overallScore}/10
                </span>
              ) : null}
            </div>
            {recommendedRow.status === "approved" || recommendedRow.weeklyWinner ? (
              <button
                type="button"
                className="auth-button"
                aria-pressed={recommendedRow.weeklyWinner}
                onClick={() =>
                  void run(() =>
                    setWinner({
                      id: recommendedRow.id,
                      kind: "weekly",
                      value: !recommendedRow.weeklyWinner,
                    }),
                  )
                }
              >
                {recommendedRow.weeklyWinner
                  ? `Clear ${weekLabel(weekId)} winner`
                  : `Pick as ${weekLabel(weekId)} winner`}
              </button>
            ) : (
              <button
                type="button"
                className="auth-button"
                onClick={() =>
                  void run(() => setStatus({ id: recommendedRow.id, status: "approved" }))
                }
              >
                Approve first
              </button>
            )}
          </div>
          {judging.summary.rationale ? (
            <p className="gallery-card-summary">{judging.summary.rationale}</p>
          ) : null}
          {runnerUpRows.length > 0 ? (
            <p className="auth-muted">
              Runners-up:{" "}
              {runnerUpRows
                .map((r) => {
                  const score = reviewById.get(r.id)?.overallScore;
                  return score !== null && score !== undefined ? `${r.title} (${score})` : r.title;
                })
                .join(", ")}
            </p>
          ) : null}
        </section>
      ) : null}

      {rows === undefined ? (
        <LoadingLine />
      ) : (
        <>
          <div className="week-tabs" role="group" aria-label="Submission status">
            {filters.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                className={"week-tab" + (filter === key ? " week-tab-active" : "")}
                onClick={() => {
                  setFilter(key);
                  setSearch("");
                  setError(null);
                }}
              >
                {label} {rows.filter(row => matches(row, key)).length}
              </button>
            ))}
          </div>
          {!!unchecked && (
            <div className="admin-actions">
              <button className="auth-button" type="button" onClick={() => void run(() => check({ weekId }))}>
                Check {unchecked} unscanned {unchecked === 1 ? "entry" : "entries"} in review
              </button>
            </div>
          )}
          {(filter === "flagged" || filter === "incomplete") && (
            <p className="auth-muted">
              {filter === "flagged" ? "Entries in review with potential eligibility issues."
                : "Entries in review with checks that could not finish. Retry or verify manually."}
            </p>
          )}
          {rows.length === 300 && (
            <p className="auth-muted">Counts and filters cover the newest 300 submissions.</p>
          )}
          {filter === "rejected" && (
            <label className="field-group">
              <span className="field-label">Search rejection reasons</span>
              <input
                type="search"
                className="field-input"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
          )}
          {!visible?.length && (
            <p className="sub-empty" role="status">
              {term ? "No matching rejection reasons."
                : !rows.length ? `No submissions for ${weekLabel(weekId)} yet.`
                : filter === "incomplete" ? "No unfinished checks reported."
                : filter === "pending" ? "No submissions waiting for review."
                : `No ${filter} submissions for ${weekLabel(weekId)}.`}
            </p>
          )}
          {viewMode === "queue" && activeQueueRow ? (
            <div className="judge-queue-layout">
              <div className="judge-queue-rail" role="listbox" aria-label="Ranked submissions">
                {visible?.map((row, idx) => {
                  const ai = reviewById.get(row.id);
                  const votes = voteById.get(row.id);
                  const isSelected = row.id === activeQueueRow.id;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={"judge-queue-item" + (isSelected ? " judge-queue-item-active" : "")}
                      onClick={() => setSelectedQueueId(row.id)}
                    >
                      <div className="judge-queue-item-top">
                        <strong>
                          #{idx + 1} {row.title}
                        </strong>
                        {ai?.overallScore !== null && ai?.overallScore !== undefined ? (
                          <span className="status-chip status-approved">AI {ai.overallScore}</span>
                        ) : ai?.status === "queued" || ai?.status === "running" ? (
                          <span className="status-chip status-pending">scanning</span>
                        ) : null}
                      </div>
                      <p className="auth-muted">
                        {STATUS_LABEL[row.status]}
                        {votes?.count ? ` · ${votes.count} ${votes.count === 1 ? "vote" : "votes"}` : ""}
                        {row.weeklyWinner ? " · weekly winner" : ""}
                      </p>
                    </button>
                  );
                })}
              </div>
              <div className="judge-queue-detail">
                <SubmissionAdminCard
                  row={activeQueueRow}
                  aiReview={reviewById.get(activeQueueRow.id)}
                  vote={voteById.get(activeQueueRow.id)}
                  weekId={weekId}
                  onCheckEligibility={() => void run(() => check({ weekId, id: activeQueueRow.id }))}
                  onRescanAi={() => void run(() => rescanAi({ submissionId: activeQueueRow.id }))}
                  onToggleVote={(voteVal, note) =>
                    void run(() =>
                      toggleVote({ submissionId: activeQueueRow.id, vote: voteVal, note }),
                    )
                  }
                  approveButton={statusButton(activeQueueRow, "approved", "Approve")}
                  pendingButton={statusButton(activeQueueRow, "pending", "Back to review")}
                  onSetWinner={(kind, value) =>
                    void run(() => setWinner({ id: activeQueueRow.id, kind, value }))
                  }
                />
              </div>
            </div>
          ) : (
            <ul className="admin-list">
              {visible?.map((row) => (
                <li key={row.id} className="admin-row">
                  <SubmissionAdminCard
                    row={row}
                    aiReview={reviewById.get(row.id)}
                    vote={voteById.get(row.id)}
                    weekId={weekId}
                    onCheckEligibility={() => void run(() => check({ weekId, id: row.id }))}
                    onRescanAi={() => void run(() => rescanAi({ submissionId: row.id }))}
                    onToggleVote={(voteVal, note) =>
                      void run(() => toggleVote({ submissionId: row.id, vote: voteVal, note }))
                    }
                    approveButton={statusButton(row, "approved", "Approve")}
                    pendingButton={statusButton(row, "pending", "Back to review")}
                    onSetWinner={(kind, value) =>
                      void run(() => setWinner({ id: row.id, kind, value }))
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

function EligibilityReview({ row, onCheck }: { row: AdminSubmission; onCheck: () => void }) {
  const scan = row.eligibility;
  const result = scan?.result;
  const flags = [...row.duplicates, ...(result?.flags ?? [])];
  const incomplete = result?.incomplete ?? [];
  const pending = scan && !result;
  const [retry, setRetry] = useState(false);
  useEffect(() => {
    setRetry(false);
    if (!pending) return;
    const timer = setTimeout(() => setRetry(true), scan.queuedAt + 600000 - Date.now());
    return () => clearTimeout(timer);
  }, [pending, scan?.queuedAt]);

  return (
    <section className="eligibility-review" aria-label="Eligibility checks">
      <div className="admin-actions">
        <strong className={flags.length || incomplete.length ? "status-pending" : ""}>
          {flags.length ? "Flagged" : incomplete.length ? "Check incomplete"
            : result ? "No flags found" : pending ? (retry ? "Check delayed" : "Checking…") : "Unchecked"}
        </strong>
        {scan?.finishedAt && <span>{formatDate(scan.finishedAt)}</span>}
        {(!pending || retry) && (
          <button type="button" className="auth-button" onClick={onCheck}>
            {scan ? "Recheck" : "Check eligibility"}
          </button>
        )}
      </div>
      {flags.map(flag => <p key={flag} className="status-pending">{flag}</p>)}
      {incomplete.map(issue => <p key={issue}>{issue}</p>)}
      {!!result?.evidence.length && <p>{result.evidence.join(" · ")}</p>}
    </section>
  );
}

function ReviewActions({ row, approve, children }: {
  row: AdminSubmission;
  approve: ReactNode;
  children: ReactNode;
}) {
  const setStatus = useMutation(adminSetSubmissionStatusRef);
  const [editing, setEditing] = useState(false);
  const [reason, setReason] = useState(row.rejectionReason ?? "");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const rejected = row.status === "rejected";

  async function save() {
    setSaving(true);
    setFailed(false);
    try {
      await setStatus({ id: row.id, status: "rejected", rejectionReason: reason.trim() });
      setEditing(false);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <>
        {rejected && (
          <p className="auth-muted">
            <strong>Why rejected</strong> · {row.rejectionReason || "No reason recorded."}
          </p>
        )}
        <div className="admin-actions">
          {approve}
          <button
            className="auth-button"
            type="button"
            onClick={() => {
              setReason(row.rejectionReason ?? "");
              setFailed(false);
              setEditing(true);
            }}
          >
            {rejected ? (row.rejectionReason ? "Edit reason" : "Add reason") : "Reject"}
          </button>
          {children}
        </div>
      </>
    );
  }

  return (
    <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <label className="field-group">
        <span className="field-label">Why rejected · Admins only · {reason.length}/500</span>
        <textarea
          className="field-input field-textarea"
          rows={3}
          autoFocus
          required
          maxLength={500}
          disabled={saving}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      {failed && <p className="form-error" role="alert">Couldn’t save the reason. Try again.</p>}
      <div className="admin-actions">
        <button className="auth-button" disabled={saving || !reason.trim()} type="submit">
          {saving ? "Saving…" : rejected ? "Save reason" : "Confirm rejection"}
        </button>
        <button className="auth-button" disabled={saving} type="button" onClick={() => setEditing(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function userListStatus(
  users: AdminUser[] | undefined,
  term: string,
  adminsOnly: boolean,
  canManage: boolean,
) {
  if (!users) return term ? "Searching…" : "Loading users…";
  const count = users.length;
  if (adminsOnly) {
    if (!count) return term ? "No matching admins." : "No admins.";
    return `Showing ${count} ${term ? "matching " : ""}${count === 1 ? "admin" : "admins"}.`;
  }
  const noun = count === 1 ? "user" : "users";
  if (term) {
    if (!count) return "No matching users.";
    return `Showing ${count} matching ${noun}.`;
  }
  const admins = users.filter((user) => user.isAdmin).length;
  const summary = `Showing ${count} signed-in ${noun}, ${admins} ${admins === 1 ? "admin" : "admins"}.`;
  return canManage
    ? summary + " Make a judge an admin after they sign in once."
    : summary + " Only a super admin can add or remove admins.";
}

function AdminUsers({ canManage }: { canManage: boolean }) {
  const [adminsOnly, setAdminsOnly] = useState(false);
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const term = input.trim();
  useEffect(() => {
    const timer = setTimeout(() => setSearch(term), 200);
    return () => clearTimeout(timer);
  }, [term]);

  // Hide stale role controls while the next lookup is pending.
  const users = useQuery(adminListUsersRef, term !== search ? "skip" : { search, adminsOnly });
  const setAdmin = useMutation(adminSetAdminRef);
  const [error, setError] = useState<string | null>(null);

  async function toggle(userId: string, isAdmin: boolean) {
    setError(null);
    try {
      await setAdmin({ userId, isAdmin });
    } catch (cause) {
      console.error("Admin change failed:", cause);
      setError("Couldn't change that user. Try again.");
    }
  }

  return (
    <>
      <label className="field-group">
        <span className="field-label">Search by name, GitHub username or email</span>
        <input
          className="field-input"
          type="search"
          autoComplete="off"
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
      </label>
      <label className="checkbox-row">
        <input
          className="checkbox-native"
          type="checkbox"
          checked={adminsOnly}
          onChange={(event) => setAdminsOnly(event.target.checked)}
        />
        <span className={`checkbox-box ${adminsOnly ? "checked" : ""}`} aria-hidden="true">
          {adminsOnly ? <Check size={12} strokeWidth={3} /> : null}
        </span>
        <span className="checkbox-text">Admins only</span>
      </label>
      <p className="auth-muted" role="status">
        {userListStatus(users, term, adminsOnly, canManage)}
      </p>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <ul className="admin-list">
        {users?.map((user) => (
          <li key={user.id} className="admin-row admin-user-row">
            <img
              className="auth-avatar"
              src={user.avatarUrl ?? "/favicon.svg"}
              alt=""
              width={32}
              height={32}
              referrerPolicy="no-referrer"
            />
            <div className="admin-row-main">
              <p className="admin-row-title">
                {user.name}
                {user.isAdmin ? <span className="status-chip status-admin">admin</span> : null}
                {user.isYou ? <span className="auth-muted">you</span> : null}
              </p>
              <p className="auth-muted">
                {user.provider === "github" ? "GitHub" : "Google"}
                {user.githubLogin ? " · " + user.githubLogin : ""}
                {user.email ? " · " + user.email : ""}
                {" · joined " + formatDate(user.createdAt)}
              </p>
            </div>
            {user.isYou || !canManage ? null : (
              <button
                type="button"
                className="auth-button"
                onClick={() => void toggle(user.id, !user.isAdmin)}
              >
                {user.isAdmin ? "Remove admin" : "Make admin"}
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function SubmissionAdminCard({
  row,
  aiReview,
  vote,
  onCheckEligibility,
  onRescanAi,
  onToggleVote,
  approveButton,
  pendingButton,
  onSetWinner,
}: {
  row: AdminSubmission;
  aiReview: AiReview | undefined;
  vote: JudgeVoteSummary | undefined;
  weekId: string;
  onCheckEligibility: () => void;
  onRescanAi: () => void;
  onToggleVote: (voteVal: boolean, note?: string) => void;
  approveButton: ReactNode;
  pendingButton: ReactNode;
  onSetWinner: (kind: "weekly" | "grand", value: boolean) => void;
}) {
  const [showAi, setShowAi] = useState(false);
  const [editingNote, setEditingNote] = useState(false);
  const [noteInput, setNoteInput] = useState(vote?.myNote ?? "");
  const isStale =
    aiReview !== undefined &&
    aiReview.status === "completed" &&
    aiReview.scannedSubmissionUpdatedAt < row.updatedAt;

  return (
    <>
      {row.screenshotUrl ? (
        <img className="admin-shot" src={row.screenshotUrl} alt="" loading="lazy" />
      ) : null}
      <div className="admin-row-main">
        <p className="admin-row-title">
          {row.title}
          <span className={"status-chip status-" + row.status}>
            {row.autoApproved ? "Auto-approved" : STATUS_LABEL[row.status]}
          </span>
          {row.weeklyWinner ? (
            <span className="status-chip status-winner">weekly winner</span>
          ) : null}
          {row.grandWinner ? (
            <span className="status-chip status-winner">grand prize</span>
          ) : null}
          {aiReview?.status === "completed" && aiReview.overallScore !== null ? (
            <span className="status-chip status-approved">AI {aiReview.overallScore}/10</span>
          ) : aiReview?.status === "queued" || aiReview?.status === "running" ? (
            <span className="status-chip status-pending">AI scanning…</span>
          ) : aiReview?.status === "failed" ? (
            <span className="status-chip status-rejected">AI scan failed</span>
          ) : null}
          {isStale ? <span className="status-chip status-pending">AI stale</span> : null}
          {aiReview?.hasHackathonMd ? (
            <span className="status-chip status-admin">hackathon.md</span>
          ) : null}
        </p>
        <p className="gallery-card-summary">{row.summary}</p>
        <p className="gallery-card-links">
          <a href={row.demoUrl} target="_blank" rel="noreferrer">Live app</a>
          <a href={row.repoUrl} target="_blank" rel="noreferrer">GitHub repo</a>
          {aiReview?.hasHackathonMd ? (
            <a
              href={row.repoUrl.replace(/\/+$/, "") + "/blob/HEAD/hackathon.md"}
              target="_blank"
              rel="noreferrer"
            >
              hackathon.md
            </a>
          ) : null}
        </p>
        <p className="auth-muted admin-contact">
          <span>Builder: {row.builderName}</span>
          {row.builderEmail ? (
            <a href={"mailto:" + row.builderEmail}>{row.builderEmail}</a>
          ) : (
            <span>no email from sign-in</span>
          )}
          {row.builderGithubLogin ? (
            <a
              href={"https://github.com/" + row.builderGithubLogin}
              target="_blank"
              rel="noreferrer"
            >
              GitHub {row.builderGithubLogin}
            </a>
          ) : null}
          {row.xHandle ? <XLink handle={row.xHandle} /> : null}
          {row.linkedinUrl ? (
            <a href={row.linkedinUrl} target="_blank" rel="noreferrer">LinkedIn</a>
          ) : null}
        </p>
        {row.teammateName ? (
          <p className="auth-muted admin-contact">
            <span>Teammate: {row.teammateName}</span>
            {row.teammateEmail ? (
              <a href={"mailto:" + row.teammateEmail}>{row.teammateEmail}</a>
            ) : null}
            {row.teammate ? <XLink handle={row.teammate} /> : null}
            {row.teammateLinkedinUrl ? (
              <a href={row.teammateLinkedinUrl} target="_blank" rel="noreferrer">
                LinkedIn
              </a>
            ) : null}
          </p>
        ) : null}
        <p className="auth-muted">
          Built with: {row.stack.length > 0 ? stackNames(row.stack).join(", ") : "not given"}
        </p>
        <p className="auth-muted">updated {formatDate(row.updatedAt)}</p>

        <EligibilityReview row={row} onCheck={onCheckEligibility} />

        {aiReview && aiReview.status === "completed" ? (
          <div className="ai-review-box">
            <div className="admin-actions">
              <button
                type="button"
                className="auth-button"
                aria-expanded={showAi}
                onClick={() => setShowAi((v) => !v)}
              >
                {showAi ? "Hide AI breakdown" : "Show AI breakdown"}
              </button>
              <button type="button" className="auth-button" onClick={onRescanAi}>
                Rescan AI
              </button>
            </div>
            {showAi ? (
              <div className="ai-review-drawer">
                {aiReview.summary ? (
                  <p className="gallery-card-summary">{aiReview.summary}</p>
                ) : null}
                {aiReview.criteriaScores ? (
                  <div className="ai-rubric-grid">
                    {(
                      [
                        ["Stack & Convex", aiReview.criteriaScores.stack],
                        ["Idea & Originality", aiReview.criteriaScores.idea],
                        ["Submission & Log", aiReview.criteriaScores.submission],
                        ["Quality & Polish", aiReview.criteriaScores.quality],
                      ] as const
                    ).map(([label, item]) => (
                      <div key={label} className="ai-rubric-cell">
                        <span className="auth-muted">{label}</span>
                        <strong>{item.score} / 10</strong>
                        <p className="auth-muted">{item.reason}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
                {aiReview.verifiedPartners.length > 0 ? (
                  <p className="auth-muted">
                    Verified partners:{" "}
                    {aiReview.verifiedPartners
                      .map((p) => `${stackNames([p.id])[0] ?? p.id} (${p.kind === "build_tooling" ? "tooling" : "code"})`)
                      .join(", ")}
                  </p>
                ) : null}
                {aiReview.claimedButUnverified.length > 0 ? (
                  <p className="form-error">
                    Unverified claims: {stackNames(aiReview.claimedButUnverified).join(", ")}
                  </p>
                ) : null}
                {aiReview.redFlags.length > 0 ? (
                  <p className="form-error">Flags: {aiReview.redFlags.join(" · ")}</p>
                ) : null}
                {aiReview.strengths.length > 0 ? (
                  <p className="auth-muted">Strengths: {aiReview.strengths.join(" · ")}</p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : aiReview?.status === "failed" ? (
          <div className="admin-actions">
            <span className="form-error">AI error: {aiReview.error ?? "Scan failed."}</span>
            <button type="button" className="auth-button" onClick={onRescanAi}>
              Retry AI scan
            </button>
          </div>
        ) : (
          <div className="admin-actions">
            <button type="button" className="auth-button" onClick={onRescanAi}>
              Scan with AI
            </button>
          </div>
        )}

        <div className="judge-vote-row">
          <button
            type="button"
            className={"auth-button" + (vote?.myVote ? " auth-button-primary" : "")}
            aria-pressed={vote?.myVote === true}
            onClick={() => onToggleVote(!vote?.myVote, vote?.myNote ?? undefined)}
          >
            {vote?.myVote
              ? `Voted (${vote.count})`
              : `+1 Judge Vote (${vote?.count ?? 0})`}
          </button>
          <button
            type="button"
            className="auth-button"
            onClick={() => {
              setNoteInput(vote?.myNote ?? "");
              setEditingNote((v) => !v);
            }}
          >
            {vote?.myNote ? "Edit judge note" : "Add judge note"}
          </button>
          {vote && vote.notes.length > 0 ? (
            <span className="auth-muted">
              Notes: {vote.notes.map((n) => `${n.judgeName}: ${n.note}`).join(" | ")}
            </span>
          ) : null}
        </div>
        {editingNote ? (
          <form
            className="winner-notes-row"
            onSubmit={(e) => {
              e.preventDefault();
              onToggleVote(true, noteInput);
              setEditingNote(false);
            }}
          >
            <input
              type="text"
              className="field-input"
              maxLength={400}
              placeholder="Private note for judges (also casts your +1 vote)"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
            />
            <button type="submit" className="auth-button">Save note</button>
            <button
              type="button"
              className="auth-button"
              onClick={() => setEditingNote(false)}
            >
              Cancel
            </button>
          </form>
        ) : null}

        <ReviewActions key={row.status} row={row} approve={approveButton}>
          {pendingButton}
          {(row.status === "approved" || row.weeklyWinner) && (
            <button
              type="button"
              className="auth-button"
              aria-pressed={row.weeklyWinner}
              onClick={() => onSetWinner("weekly", !row.weeklyWinner)}
            >
              {row.weeklyWinner ? "Clear weekly winner" : "Pick as weekly winner"}
            </button>
          )}
          {(row.status === "approved" || row.grandWinner) && (
            <button
              type="button"
              className="auth-button"
              aria-pressed={row.grandWinner}
              onClick={() => onSetWinner("grand", !row.grandWinner)}
            >
              {row.grandWinner ? "Clear grand prize" : "Pick for grand prize"}
            </button>
          )}
        </ReviewActions>
      </div>
    </>
  );
}
