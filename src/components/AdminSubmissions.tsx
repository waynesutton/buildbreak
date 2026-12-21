import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  Ban,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Clock,
  Columns2,
  ListChecks,
  type LucideIcon,
  RefreshCw,
  ScanSearch,
  Sparkles,
  Table2,
  ThumbsUp,
  Trophy,
} from "lucide-react";
import { useMutation, useQuery } from "convex/react";
import { SCHEDULE_WEEKS } from "../data/schedule";
import {
  adminCheckEligibilityRef,
  adminListSubmissionsRef,
  adminSetSubmissionStatusRef,
  adminSetWinnerRef,
  autoApprovalRef,
  judgingRegenerateWeekPickRef,
  judgingRescanSubmissionRef,
  judgingStartWeekScanRef,
  judgingToggleVoteRef,
  judgingWeekDataRef,
  setAutoApprovalRef,
  weekWindowsRef,
  type AdminSubmission,
  type AiReview,
  type JudgeVoteSummary,
  type SubmissionStatus,
} from "../lib/convexApi";
import { useStored } from "./AdminShell";
import { type AiPick, SubmissionDetail } from "./AdminSubmissionDetail";
import {
  Button,
  Drawer,
  Empty,
  ErrorText,
  formatDate,
  ListGroup,
  ListItem,
  Loading,
  PageBar,
  plural,
  SearchField,
  Segmented,
  Split,
  Status,
  Switch,
  type Tone,
  useRun,
  useToast,
} from "./AdminUi";
import { latestStartedWeekId, stackNames, useWeekClock, weekLabel } from "./GalleryPages";

const FILTERS = [
  ["all", "All"],
  ["pending", "Review"],
  ["flagged", "Flagged"],
  ["incomplete", "Incomplete"],
  ["approved", "Approved"],
  ["rejected", "Rejected"],
] as const;

type Filter = (typeof FILTERS)[number][0];
type Sort = "ai" | "votes" | "newest";
type Stage = "flagged" | "incomplete" | "pending" | "approved" | "rejected";

export const STAGE: Record<Stage, { label: string; tone: Tone; icon: LucideIcon }> = {
  flagged: { label: "Flagged", tone: "warn", icon: CircleAlert },
  incomplete: { label: "Check incomplete", tone: "warn", icon: CircleDashed },
  pending: { label: "In review", tone: "neutral", icon: Clock },
  approved: { label: "Approved", tone: "ok", icon: CircleCheck },
  rejected: { label: "Rejected", tone: "bad", icon: Ban },
};

const STAGES = Object.keys(STAGE) as Array<Stage>;

function matches(row: AdminSubmission, filter: Filter) {
  if (filter === "flagged") {
    return row.status === "pending" && !!(row.duplicates.length || row.eligibility?.result?.flags.length);
  }
  if (filter === "incomplete") {
    return row.status === "pending" && !!row.eligibility?.result?.incomplete.length;
  }
  return filter === "all" || row.status === filter;
}

/** Where an entry sits in the list. Flagged and incomplete entries are still in review. */
export function stageOf(row: AdminSubmission): Stage {
  if (matches(row, "flagged")) return "flagged";
  if (matches(row, "incomplete")) return "incomplete";
  return row.status;
}

function StageStatus({ row }: { row: AdminSubmission }) {
  const { label, tone, icon } = STAGE[stageOf(row)];
  return <Status tone={tone} icon={icon}>{row.autoApproved && row.status === "approved" ? "Auto-approved" : label}</Status>;
}

function found(row: AdminSubmission, term: string) {
  return [row.title, row.builderName, row.builderEmail, row.builderGithubLogin, row.teammateName, row.rejectionReason]
    .some((text) => text?.toLowerCase().includes(term));
}

export function AdminSubmissions({ canConfigure, week, onWeek, item, onItem }: {
  canConfigure: boolean;
  week: string | null;
  onWeek: (weekId: string) => void;
  item: string | null;
  onItem: (id: string | null) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("ai");
  const [search, setSearch] = useState("");
  const [layout, setLayout] = useStored("bb-admin-layout", "split");
  const [shortcuts, setShortcuts] = useStored("bb-admin-shortcuts", "on");
  const [closed, setClosed] = useState<ReadonlySet<Stage>>(new Set<Stage>(["rejected"]));
  const toast = useToast();
  const { run, error, busy, setError } = useRun();
  const page = useRef<HTMLDivElement>(null);
  const itemNow = useRef(item);
  itemNow.current = item;

  const windows = useQuery(weekWindowsRef, {});
  const now = useWeekClock(windows);
  const known = SCHEDULE_WEEKS.some((entry) => entry.id === week) ? week : null;
  const weekId = known ?? (windows ? latestStartedWeekId(windows, now) : null);
  const open = windows?.weeks.some((w) => w.weekId === weekId && now >= w.opensAt && now < w.closesAt);
  const autoApprove = useQuery(autoApprovalRef, weekId ? { weekId } : "skip");
  const rows = useQuery(adminListSubmissionsRef, weekId ? { weekId } : "skip");
  const judging = useQuery(judgingWeekDataRef, weekId ? { weekId } : "skip");

  const setAutoApproval = useMutation(setAutoApprovalRef);
  const setStatus = useMutation(adminSetSubmissionStatusRef);
  const check = useMutation(adminCheckEligibilityRef);
  const setWinner = useMutation(adminSetWinnerRef);
  const startScan = useMutation(judgingStartWeekScanRef);
  const rescan = useMutation(judgingRescanSubmissionRef);
  const regeneratePick = useMutation(judgingRegenerateWeekPickRef);
  const toggleVote = useMutation(judgingToggleVoteRef);

  const reviews = useMemo(() => new Map((judging?.reviews ?? []).map((r) => [r.submissionId, r])), [judging]);
  const votes = useMemo(() => new Map((judging?.votes ?? []).map((v) => [v.submissionId, v])), [judging]);

  const term = search.trim().toLowerCase();
  const visible = useMemo(() => {
    const score = (row: AdminSubmission) =>
      sort === "ai" ? (reviews.get(row.id)?.overallScore ?? -1) : sort === "votes" ? (votes.get(row.id)?.count ?? 0) : 0;
    return (rows ?? [])
      .filter((row) => matches(row, filter) && (!term || found(row, term)))
      .sort((a, b) => score(b) - score(a) || b.updatedAt - a.updatedAt);
  }, [rows, reviews, votes, filter, sort, term]);

  const split = layout !== "table";
  const groups = STAGES.map((stage) => ({ stage, rows: visible.filter((row) => stageOf(row) === stage) }));
  // One filter or a search shows its matches even if that group was folded.
  const isOpen = (stage: Stage) => !closed.has(stage) || filter !== "all" || term !== "";
  const order = split ? groups.flatMap((group) => (isOpen(group.stage) ? group.rows : [])) : visible;
  const picked = item ? rows?.find((row) => row.id === item) : undefined;
  const active = picked ?? (split ? (order[0] ?? visible[0]) : undefined);

  const pickRow = rows?.find((row) => row.id === judging?.summary?.recommendedSubmissionId);
  const pick: AiPick | null =
    pickRow && judging?.summary
      ? {
          id: pickRow.id,
          rationale: judging.summary.rationale,
          runnersUp: judging.summary.runnerUpIds.flatMap((id) => {
            const row = rows?.find((entry) => entry.id === id);
            return row ? [{ id, title: row.title, score: reviews.get(id)?.overallScore ?? null }] : [];
          }),
        }
      : null;

  // In the split view a decision moves on to the next entry in the same group.
  function decide(row: AdminSubmission, status: SubmissionStatus, rejectionReason?: string) {
    const group = groups.find((entry) => entry.stage === stageOf(row))?.rows ?? [];
    const at = group.findIndex((entry) => entry.id === row.id);
    const next = group[at + 1] ?? group[at - 1];
    const before = { status: row.status, rejectionReason: row.rejectionReason };
    // Hold this entry open, or the default selection jumps when it changes group.
    if (split && item === null) onItem(row.id);
    const verb = status === "approved" ? "Approved" : status === "rejected" ? "Rejected" : "Moved back to review:";
    return run(() => setStatus({ id: row.id, status, ...(rejectionReason ? { rejectionReason } : {}) }), {
      done: `${verb} ${row.title}`,
      undo:
        before.status === status || (before.status === "rejected" && !before.rejectionReason)
          ? undefined
          : () => {
              void run(() =>
                setStatus({
                  id: row.id,
                  status: before.status,
                  ...(before.status === "rejected" ? { rejectionReason: before.rejectionReason } : {}),
                }),
              ).then((ok) => { if (ok) onItem(row.id); });
            },
    }).then((ok) => {
      const moveOn = ok && split && row.status === "pending" && status !== "pending";
      if (moveOn && next && itemNow.current === row.id) onItem(next.id);
      return ok;
    });
  }

  function vote(row: AdminSubmission, value: boolean, note?: string) {
    return run(() => toggleVote({ submissionId: row.id, vote: value, note }));
  }

  // J and K move, A approves, R rejects, V votes, / searches. Off while typing.
  const keys = useRef<(event: KeyboardEvent) => void>(() => {});
  keys.current = (event) => {
    const target = event.target as HTMLElement;
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (shortcuts !== "on" || target.closest("input, textarea, select, details[open], .adm-confirm")) return;
    const key = event.key.toLowerCase();
    if (key === "/") {
      event.preventDefault();
      page.current?.querySelector<HTMLInputElement>("input[type=search]")?.focus();
      return;
    }
    if (!active || busy || event.repeat && key !== "j" && key !== "k") return;
    if (key === "j" || key === "k") {
      const next = order[order.findIndex((row) => row.id === active.id) + (key === "j" ? 1 : -1)];
      if (!next) return;
      event.preventDefault();
      onItem(next.id);
    } else if (key === "a" && active.status !== "approved") {
      void decide(active, "approved");
    } else if (key === "r") {
      event.preventDefault();
      page.current?.querySelector<HTMLButtonElement>("[data-shortcut=reject]")?.click();
    } else if (key === "v") {
      const mine = votes.get(active.id);
      void vote(active, !mine?.myVote, mine?.myNote ?? undefined);
    }
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keys.current(event);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const activeId = active?.id;
  useEffect(() => {
    page.current?.querySelector(".adm-item[aria-current]")?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  if (!windows || weekId === null) return <Loading />;

  const weekInfo = SCHEDULE_WEEKS.find((entry) => entry.id === weekId);
  const count = (key: Filter) => (rows ?? []).filter((row) => matches(row, key)).length;
  const unchecked = (rows ?? []).filter((row) => row.status === "pending" && !row.eligibility).length;
  const scanning = (judging?.reviews ?? []).filter((r) => r.status === "queued" || r.status === "running").length;

  const detail = active ? (
    <SubmissionDetail
      key={active.id}
      row={active}
      status={<StageStatus row={active} />}
      review={reviews.get(active.id)}
      vote={votes.get(active.id)}
      pick={pick?.id === active.id ? pick : null}
      weekId={weekId}
      busy={busy}
      error={error}
      shortcuts={shortcuts === "on"}
      onShortcuts={(on) => setShortcuts(on ? "on" : "off")}
      onOpen={onItem}
      onBack={split ? () => onItem(null) : undefined}
      onClose={split ? undefined : () => onItem(null)}
      onDecide={(status, reason) => decide(active, status, reason)}
      onCheck={() => void run(() => check({ weekId, id: active.id }), { done: "Eligibility check started" })}
      onRescan={() => void run(() => rescan({ submissionId: active.id }), { done: "AI scan queued" })}
      onVote={(value, note) => vote(active, value, note)}
      onWinner={(kind, value) =>
        void run(() => setWinner({ id: active.id, kind, value }), {
          done: value
            ? `${active.title} is the ${kind === "weekly" ? weekLabel(weekId) + " winner" : "Grand Prize pick"}`
            : `Cleared ${active.title}`,
          fallback: "Couldn't save that pick. An app can only win one weekly prize.",
        })
      }
    />
  ) : null;

  const empty = (
    <Empty
      title={
        term
          ? "Nothing matches that search"
          : !rows?.length
            ? `No submissions for ${weekLabel(weekId)} yet`
            : filter === "incomplete"
              ? "No unfinished checks"
              : filter === "pending"
                ? "Nothing is waiting for review"
                : `No ${filter} submissions this week`
      }
    >
      {term || filter !== "all" ? (
        <Button onClick={() => { setSearch(""); setFilter("all"); }}>Show all entries</Button>
      ) : null}
    </Empty>
  );

  return (
    <div ref={page} className="adm-page adm-page-fill">
      <PageBar
        actions={
          <>
            {open && autoApprove !== undefined ? (
              canConfigure ? (
                <Switch
                  checked={autoApprove}
                  disabled={busy}
                  onChange={(enabled) =>
                    void run(() => setAutoApproval({ weekId, enabled }), {
                      done: enabled
                        ? `Clean entries now go live by themselves in ${weekLabel(weekId)}`
                        : "Auto-approve is off",
                    })
                  }
                >
                  Auto-approve clean entries
                </Switch>
              ) : (
                <span className="adm-muted">Auto-approve is {autoApprove ? "on" : "off"}</span>
              )
            ) : null}
            {unchecked > 0 ? (
              <Button
                icon={ListChecks}
                disabled={busy}
                title="Runs the eligibility check on entries that don't have one"
                onClick={() => void run(() => check({ weekId }), { done: "Eligibility checks started" })}
              >
                Check {plural(unchecked, "entry", "entries")}
              </Button>
            ) : null}
            {(judging?.reviews.length ?? 0) > 0 ? (
              <Button
                icon={RefreshCw}
                disabled={busy}
                onClick={() => void run(() => regeneratePick({ weekId }), { done: "Refreshing the AI pick" })}
              >
                Refresh AI pick
              </Button>
            ) : null}
            <Button
              icon={ScanSearch}
              disabled={busy || scanning > 0}
              onClick={() =>
                void run(async () => {
                  const { queued } = await startScan({ weekId });
                  toast(
                    queued > 0
                      ? `Queued ${plural(queued, "entry", "entries")} for AI scan`
                      : "Every entry is scanned. Refreshing the AI pick.",
                  );
                })
              }
            >
              {scanning > 0 ? `Scanning ${scanning}…` : "Run AI scan"}
            </Button>
          </>
        }
      >
        <Segmented
          label="Week"
          value={weekId}
          options={SCHEDULE_WEEKS.map(({ id, label }) => ({ value: id, label }))}
          onChange={(id) => {
            setSearch("");
            setError(null);
            onWeek(id);
          }}
        />
        <span className="adm-muted adm-weekdates">
          {weekInfo?.dates.replace("-", " to ")}{open ? ", open now" : ""}
        </span>
      </PageBar>

      {rows === undefined ? (
        <Loading />
      ) : (
        <>
          {rows.length > 0 ? <Stats rows={rows} reviews={reviews} votes={votes} /> : null}
          <div className="adm-toolbar">
            <Segmented
              label="Submission status"
              value={filter}
              options={FILTERS.map(([value, label]) => ({ value, label, count: count(value) }))}
              onChange={setFilter}
            />
            <div className="adm-toolbar-end">
              <SearchField label="App, builder or reason" value={search} onChange={setSearch} />
              <label className="adm-sort">
                <span className="adm-sr">Sort by</span>
                <select className="adm-input" value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
                  <option value="ai">AI rank</option>
                  <option value="votes">Judge votes</option>
                  <option value="newest">Newest</option>
                </select>
              </label>
              <div className="adm-seg adm-layout" role="group" aria-label="Layout">
                <button type="button" aria-pressed={split} title="Split view" onClick={() => setLayout("split")}>
                  <Columns2 aria-hidden="true" /><span className="adm-sr">Split view</span>
                </button>
                <button type="button" aria-pressed={!split} title="Table view" onClick={() => setLayout("table")}>
                  <Table2 aria-hidden="true" /><span className="adm-sr">Table view</span>
                </button>
              </div>
            </div>
          </div>
          {rows.length === 300 ? <p className="adm-note">Counts cover the newest 300 submissions.</p> : null}
          {active ? null : <ErrorText>{error}</ErrorText>}

          {split ? (
            <Split
              label="Submissions"
              open={picked !== undefined}
              list={
                visible.length === 0 ? empty : (
                  groups.map(({ stage, rows: members }) => (
                    <ListGroup
                      key={stage}
                      label={STAGE[stage].label}
                      icon={STAGE[stage].icon}
                      tone={STAGE[stage].tone}
                      count={members.length}
                      open={isOpen(stage)}
                      onToggle={() =>
                        setClosed((current) => {
                          const next = new Set(current);
                          if (!next.delete(stage)) next.add(stage);
                          return next;
                        })
                      }
                    >
                      {members.map((row) => (
                        <ListItem
                          key={row.id}
                          selected={row.id === active?.id}
                          onSelect={() => onItem(row.id)}
                          icon={<RowIcon row={row} isPick={row.id === pick?.id} />}
                          title={row.title}
                          meta={row.teammateName ? `${row.builderName} and ${row.teammateName}` : row.builderName}
                          right={<Scores review={reviews.get(row.id)} vote={votes.get(row.id)} />}
                        />
                      ))}
                    </ListGroup>
                  ))
                )
              }
            >
              {detail ?? empty}
            </Split>
          ) : (
            <div className="adm-table-scroll">
              {pick && pickRow && !term && filter === "all" ? (
                <section className="adm-pick" aria-label="AI recommended winner">
                  <Sparkles aria-hidden="true" />
                  <div>
                    <strong>AI recommends {pickRow.title}</strong>
                    {pick.rationale ? <p>{pick.rationale}</p> : null}
                  </div>
                  <Button onClick={() => onItem(pickRow.id)}>Review entry</Button>
                </section>
              ) : null}
              {visible.length === 0 ? empty : (
                <SubmissionTable
                  rows={visible}
                  reviews={reviews}
                  votes={votes}
                  sort={sort}
                  onSort={setSort}
                  activeId={active?.id}
                  pickId={pick?.id}
                  onSelect={onItem}
                />
              )}
              {detail ? <Drawer onClose={() => onItem(null)}>{detail}</Drawer> : null}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function RowIcon({ row, isPick }: { row: AdminSubmission; isPick: boolean }) {
  const { icon: Icon, tone, label } = STAGE[stageOf(row)];
  if (row.weeklyWinner || row.grandWinner) {
    return <><Trophy aria-hidden="true" className="adm-tone-ok" /><span className="adm-sr">Winner. </span></>;
  }
  if (isPick) return <><Sparkles aria-hidden="true" className="adm-tone-ok" /><span className="adm-sr">AI pick. </span></>;
  return <><Icon aria-hidden="true" className={`adm-tone-${tone}`} /><span className="adm-sr">{label}. </span></>;
}

function Scores({ review, vote }: { review: AiReview | undefined; vote: JudgeVoteSummary | undefined }) {
  return (
    <>
      {vote?.count ? (
        <span className="adm-votes"><ThumbsUp aria-hidden="true" /><span className="adm-sr">Votes </span>{vote.count}</span>
      ) : null}
      <span className="adm-score"><span className="adm-sr">AI score </span>{scoreText(review)}</span>
    </>
  );
}

function scoreText(review: AiReview | undefined): string {
  if (review?.status === "queued" || review?.status === "running") return "…";
  if (review?.status === "failed") return "failed";
  return review?.overallScore?.toString() ?? "–";
}

function Stats({ rows, reviews, votes }: {
  rows: Array<AdminSubmission>;
  reviews: Map<string, AiReview>;
  votes: Map<string, JudgeVoteSummary>;
}) {
  const total = rows.length;
  const items = [
    ["Decided", rows.filter((row) => row.status !== "pending").length, "ok"],
    ["Need a check", rows.filter((row) => ["flagged", "incomplete"].includes(stageOf(row))).length, "warn"],
    ["Scored by AI", rows.filter((row) => reviews.get(row.id)?.status === "completed").length, "ok"],
    ["With a judge vote", rows.filter((row) => votes.get(row.id)?.count).length, "ok"],
  ] as const;
  return (
    <dl className="adm-stats">
      {items.map(([label, value, tone]) => (
        <div key={label} className="adm-stat">
          <dt>{label}</dt>
          <dd><strong>{value}</strong> of {total}</dd>
          <i aria-hidden="true"><b className={`adm-fill-${tone}`} style={{ width: `${(value / total) * 100}%` }} /></i>
        </div>
      ))}
    </dl>
  );
}

function SubmissionTable({ rows, reviews, votes, sort, onSort, activeId, pickId, onSelect }: {
  rows: Array<AdminSubmission>;
  reviews: Map<string, AiReview>;
  votes: Map<string, JudgeVoteSummary>;
  sort: Sort;
  onSort: (sort: Sort) => void;
  activeId?: string;
  pickId?: string;
  onSelect: (id: string) => void;
}) {
  const sortable = (key: Sort, label: string, className: string) => (
    <th scope="col" className={className} aria-sort={sort === key ? "descending" : undefined}>
      <button type="button" onClick={() => onSort(key)}>
        {label}
        {sort === key ? <ArrowDown aria-hidden="true" /> : null}
      </button>
    </th>
  );
  return (
    <div className="adm-panel">
      <table className="adm-table adm-table-subs">
        <thead>
          <tr>
            <th scope="col">App</th>
            <th scope="col">Status</th>
            {sortable("ai", "AI", "adm-num")}
            {sortable("votes", "Votes", "adm-num adm-col-votes")}
            <th scope="col" className="adm-col-stack">Built with</th>
            {sortable("newest", "Updated", "adm-col-date")}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className="adm-row-link"
              aria-current={row.id === activeId ? "true" : undefined}
              onClick={() => onSelect(row.id)}
            >
              <td>
                <span className="adm-app">
                  {row.screenshotUrl ? (
                    <img src={row.screenshotUrl} alt="" width={48} height={32} loading="lazy" />
                  ) : (
                    <span className="adm-noshot" />
                  )}
                  <span>
                    <button type="button" onClick={(event) => { event.stopPropagation(); onSelect(row.id); }}>
                      {row.title}
                    </button>
                    <span className="adm-muted">
                      {row.builderName}
                      {row.weeklyWinner || row.grandWinner ? ", winner" : row.id === pickId ? ", AI pick" : ""}
                    </span>
                  </span>
                </span>
              </td>
              <td><StageStatus row={row} /></td>
              <td className="adm-num">{scoreText(reviews.get(row.id))}</td>
              <td className="adm-num adm-col-votes">{votes.get(row.id)?.count ?? 0}</td>
              <td className="adm-secondary adm-col-stack">{stackNames(row.stack).join(", ") || "Not given"}</td>
              <td className="adm-muted adm-col-date">{formatDate(row.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
