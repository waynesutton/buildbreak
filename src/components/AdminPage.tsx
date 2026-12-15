import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  LoadingLine,
  STATUS_LABEL,
  SubPage,
  XLink,
  latestStartedWeekId,
  weekLabel,
  stackNames,
} from "./GalleryPages";
import { SCHEDULE_WEEKS } from "../data/schedule";
import {
  adminListSubmissionsRef,
  adminListUsersRef,
  adminSetAdminRef,
  adminSetSubmissionStatusRef,
  adminSetWinnerRef,
  meRef,
  weekWindowsRef,
  type AdminSubmission,
  type AdminUser,
  type SubmissionStatus,
} from "../lib/convexApi";

type AdminTab = "submissions" | "users";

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
        {(["submissions", "users"] as const).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={"week-tab" + (tab === key ? " week-tab-active" : "")}
            onClick={() => setTab(key)}
          >
            {key === "submissions" ? "Submissions" : "Users"}
          </button>
        ))}
      </div>
      {tab === "submissions" ? <AdminSubmissions /> : <AdminUsers />}
    </>
  );
}

function AdminSubmissions() {
  const windows = useQuery(weekWindowsRef, {});
  const [picked, setPicked] = useState<string | null>(null);
  const weekId = picked ?? (windows ? latestStartedWeekId(windows, Date.now()) : null);
  const rows = useQuery(adminListSubmissionsRef, weekId ? { weekId } : "skip");
  const setStatus = useMutation(adminSetSubmissionStatusRef);
  const setWinner = useMutation(adminSetWinnerRef);
  const [error, setError] = useState<string | null>(null);

  if (!windows || weekId === null) return <LoadingLine />;

  async function run(action: () => Promise<null>) {
    setError(null);
    try {
      await action();
    } catch (cause) {
      console.error("Admin action failed:", cause);
      setError("That didn't save. Approve a submission before picking it as a winner.");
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

  const pending = rows?.filter((r) => r.status === "pending").length ?? 0;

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
            onClick={() => setPicked(week.id)}
          >
            {week.label}
          </button>
        ))}
      </div>

      {error ? <p className="form-error" role="alert">{error}</p> : null}

      {rows === undefined ? (
        <LoadingLine />
      ) : rows.length === 0 ? (
        <p className="sub-empty">No submissions for {weekLabel(weekId)} yet.</p>
      ) : (
        <>
          <p className="auth-muted">
            {rows.length} submitted, {pending} waiting for review
          </p>
          <ul className="admin-list">
            {rows.map((row) => (
              <li key={row.id} className="admin-row">
                {row.screenshotUrl ? (
                  <img className="admin-shot" src={row.screenshotUrl} alt="" loading="lazy" />
                ) : null}
                <div className="admin-row-main">
                  <p className="admin-row-title">
                    {row.title}
                    <span className={"status-chip status-" + row.status}>
                      {STATUS_LABEL[row.status]}
                    </span>
                    {row.weeklyWinner ? (
                      <span className="status-chip status-winner">weekly winner</span>
                    ) : null}
                    {row.grandWinner ? (
                      <span className="status-chip status-winner">grand prize</span>
                    ) : null}
                  </p>
                  <p className="gallery-card-summary">{row.summary}</p>
                  <p className="gallery-card-links">
                    <a href={row.demoUrl} target="_blank" rel="noreferrer">Live app</a>
                    <a href={row.repoUrl} target="_blank" rel="noreferrer">GitHub repo</a>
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
                  <div className="admin-actions">
                    {statusButton(row, "approved", "Approve")}
                    {statusButton(row, "rejected", "Reject")}
                    {statusButton(row, "pending", "Back to review")}
                    <button
                      type="button"
                      className="auth-button"
                      aria-pressed={row.weeklyWinner}
                      onClick={() =>
                        void run(() =>
                          setWinner({ id: row.id, kind: "weekly", value: !row.weeklyWinner }),
                        )
                      }
                    >
                      {row.weeklyWinner ? "Clear weekly winner" : "Pick as weekly winner"}
                    </button>
                    <button
                      type="button"
                      className="auth-button"
                      aria-pressed={row.grandWinner}
                      onClick={() =>
                        void run(() =>
                          setWinner({ id: row.id, kind: "grand", value: !row.grandWinner }),
                        )
                      }
                    >
                      {row.grandWinner ? "Clear grand prize" : "Pick for grand prize"}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function userListStatus(users: AdminUser[] | undefined, term: string, adminsOnly: boolean) {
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
  return `Showing ${count} signed-in ${noun}, ${admins} ${admins === 1 ? "admin" : "admins"}. Make a judge an admin after they sign in once.`;
}

function AdminUsers() {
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
        {userListStatus(users, term, adminsOnly)}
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
            {user.isYou ? null : (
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
