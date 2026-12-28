import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Ban,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Clock,
  Columns2,
  Inbox,
  ListChecks,
  type LucideIcon,
  RefreshCw,
  ScanSearch,
  Sparkles,
  Table2,
  ThumbsUp,
  Trophy,
  Users,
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
import { mendCut } from "../../convex/aiText";
import { ordinal, type Place, rankPlaces } from "../lib/adminRanking";
import {
  ADMIN_SORT_OPTIONS,
  compareAdminSubmissions,
  matchesStack,
  partnerStackSummary,
  stackNameById,
  stackOptionsFor,
  type AdminSort,
} from "../lib/submissionFilters";
import type { AdminRank } from "../lib/useAdminLocation";
import { PHONE, useMedia } from "../lib/useMedia";
import { useStored } from "../lib/useStored";
import { type AiPick, RepeatStatus, SubmissionDetail } from "./AdminSubmissionDetail";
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
  PageTabs,
  PhoneTools,
  plural,
  SearchField,
  Segmented,
  Split,
  Status,
  Switch,
  cx,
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
  ["repeat", "Earlier week"],
] as const;

type Filter = (typeof FILTERS)[number][0];
type Sort = AdminSort;
type Group = { key: string; label: string; tone: Tone; icon: LucideIcon; rows: Array<AdminSubmission> };
type Stage = "flagged" | "incomplete" | "pending" | "approved" | "rejected";

export const STAGE: Record<Stage, { label: string; tone: Tone; icon: LucideIcon }> = {
  flagged: { label: "Flagged", tone: "warn", icon: CircleAlert },
  incomplete: { label: "Check incomplete", tone: "warn", icon: CircleDashed },
  pending: { label: "In review", tone: "neutral", icon: Clock },
  approved: { label: "Approved", tone: "ok", icon: CircleCheck },
  rejected: { label: "Rejected", tone: "bad", icon: Ban },
};

const TABS = [
  { value: "queue", label: "Review queue", icon: Inbox },
  { value: "ai", label: "AI ranking", icon: Sparkles },
  { value: "judges", label: "Judge ranking", icon: Users },
] as const;

const STAGES = Object.keys(STAGE) as Array<Stage>;

function matches(row: AdminSubmission, filter: Filter) {
  if (filter === "flagged") {
    return row.status === "pending" && !!(row.duplicates.length || row.eligibility?.result?.flags.length);
  }
  if (filter === "incomplete") {
    return row.status === "pending" && !!row.eligibility?.result?.incomplete.length;
  }
  if (filter === "repeat") return !!row.repeat;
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
  return [
    row.title,
    row.builderName,
    row.builderEmail,
    row.builderGithubLogin,
    row.teammateName,
    row.rejectionReason,
    ...stackNames(row.stack),
  ].some((text) => text?.toLowerCase().includes(term));
}

export function AdminSubmissions({ canConfigure, week, onWeek, rank, onRank, item, onItem }: {
  canConfigure: boolean;
  week: string | null;
  onWeek: (weekId: string) => void;
  rank: AdminRank;
  onRank: (rank: AdminRank) => void;
  item: string | null;
  onItem: (id: string | null) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("ai");
  const [stackFilter, setStackFilter] = useState("");
  const [search, setSearch] = useState("");
  const [layout, setLayout] = useStored("bb-admin-layout", "split");
  const [names, setNames] = useStored("bb-admin-voters", "on");
  const [judgeChoice, setJudgeChoice] = useState("");
  const [shortcuts, setShortcuts] = useStored("bb-admin-shortcuts", "on");
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set(["rejected"]));
  const phone = useMedia(PHONE);
  const toast = useToast();
  const { run, error, busy, setError } = useRun();
  const page = useRef<HTMLDivElement>(null);
  const itemNow = useRef(item);
  itemNow.current = item;
  const byKey = useRef(false);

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

  // Everyone who voted this week, for the Judge ranking's filter.
  const judges = useMemo(() => {
    const found = new Map<string, { id: string; name: string; votes: number }>();
    for (const { voters } of votes.values()) {
      for (const { judgeId, name, isYou } of voters) {
        const judge = found.get(judgeId) ?? { id: judgeId, name: isYou ? `${name} (you)` : name, votes: 0 };
        found.set(judgeId, { ...judge, votes: judge.votes + 1 });
      }
    }
    return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [votes]);
  const judge = rank === "judges" ? judges.find((entry) => entry.id === judgeChoice) : undefined;
  const judgeId = judge?.id;
  const showNames = rank === "judges" && names === "on";

  const stackOptions = useMemo(() => stackOptionsFor(rows ?? []), [rows]);
  const activeStackName = stackFilter ? stackNameById(stackFilter) : null;

  const term = search.trim().toLowerCase();
  const visible = useMemo(() => {
    const scores = {
      aiScore: (id: string) => reviews.get(id)?.overallScore ?? -1,
      voteCount: (id: string) => votes.get(id)?.count ?? 0,
    };
    return (rows ?? [])
      .filter(
        (row) =>
          (rank || matches(row, filter)) &&
          matchesStack(row.stack, stackFilter) &&
          (!judgeId || votes.get(row.id)?.voters.some((voter) => voter.judgeId === judgeId)) &&
          (!term || found(row, term)),
      )
      .sort((a, b) => compareAdminSubmissions(a, b, sort, scores));
  }, [rows, reviews, votes, rank, judgeId, filter, stackFilter, sort, term]);

  // Places come from the whole week, so a search never changes them. Each uses its own signal only.
  const places = useMemo(() => {
    const inRunning = (rows ?? []).filter((row) => row.status !== "rejected");
    return {
      ai: rankPlaces(inRunning, (row) => reviews.get(row.id)?.overallScore ?? null),
      judges: rankPlaces(inRunning, (row) => votes.get(row.id)?.count || null),
    };
  }, [rows, reviews, votes]);

  const split = layout !== "table";
  const groups: Array<Group> = rank
    ? rankedGroups(rank, visible, places[rank])
    : STAGES.map((stage) => ({ key: stage, ...STAGE[stage], rows: visible.filter((row) => stageOf(row) === stage) }));
  const listed = rank ? groups.flatMap((group) => group.rows) : visible;
  // One filter or a search shows its matches even if that group was folded.
  const isOpen = (key: string) =>
    !closed.has(key) || judge !== undefined || stackFilter !== "" || (!rank && filter !== "all") || term !== "";
  const order = split ? groups.flatMap((group) => (isOpen(group.key) ? group.rows : [])) : listed;
  const picked = item ? rows?.find((row) => row.id === item) : undefined;
  const active = picked ?? (split ? (order[0] ?? listed[0]) : undefined);

  const pickRow = rows?.find((row) => row.id === judging?.summary?.recommendedSubmissionId);
  const pick: AiPick | null =
    pickRow && judging?.summary
      ? {
          id: pickRow.id,
          rationale: judging.summary.rationale && mendCut(judging.summary.rationale),
          runnersUp: judging.summary.runnerUpIds.flatMap((id) => {
            const row = rows?.find((entry) => entry.id === id);
            return row ? [{ id, title: row.title, score: reviews.get(id)?.overallScore ?? null }] : [];
          }),
        }
      : null;

  // In the split view a decision moves on to the next entry in the same group.
  function decide(row: AdminSubmission, status: SubmissionStatus, rejectionReason?: string) {
    const group = groups.find((entry) => entry.rows.includes(row))?.rows ?? [];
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
    // A vote can move this entry up the judge ranking. Keep it open.
    if (split && item === null) onItem(row.id);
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
      byKey.current = true;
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
    // Back on a phone returns to where the list was, not to its first entry.
    if (itemNow.current === null && phone) return;
    const current = page.current?.querySelector<HTMLElement>(".adm-item[aria-current]");
    current?.scrollIntoView({ block: "nearest" });
    // J and K carry focus along, so a screen reader says each entry.
    if (byKey.current) current?.focus({ preventScroll: true });
    byKey.current = false;
  }, [activeId, phone]);

  if (!windows || weekId === null) return <Loading />;

  const weekInfo = SCHEDULE_WEEKS.find((entry) => entry.id === weekId);
  const count = (key: Filter) =>
    (rows ?? []).filter((row) => matchesStack(row.stack, stackFilter) && matches(row, key)).length;
  const unchecked = (rows ?? []).filter((row) => row.status === "pending" && (!row.eligibility || (row.eligibility.result && !row.eligibility.result.checks))).length;
  const scanning = (judging?.reviews ?? []).filter((r) => r.status === "queued" || r.status === "running").length;

  const detail = active ? (
    <SubmissionDetail
      key={active.id}
      row={active}
      status={<><StageStatus row={active} /><Standing ai={places.ai.get(active.id)} judges={places.judges.get(active.id)} /></>}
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
            : stackFilter
              ? `No submissions using ${activeStackName ?? "that stack"} match`
              : filter === "incomplete"
                ? "No unfinished checks"
                : filter === "repeat"
                  ? "No entry here was in an earlier week"
                  : filter === "pending"
                    ? "Nothing is waiting for review"
                    : `No ${filter} submissions this week`
      }
    >
      {term || stackFilter !== "" || (!rank && filter !== "all") || judgeChoice !== "" ? (
        <Button onClick={() => { setSearch(""); setFilter("all"); setStackFilter(""); setJudgeChoice(""); }}>
          Show all entries
        </Button>
      ) : null}
    </Empty>
  );

  const tools = (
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
          title="Runs the eligibility check on entries that don't have one or were checked under the old rules"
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
  );

  return (
    <div ref={page} className="adm-page adm-page-fill">
      <PageTabs
        label="Submissions view"
        value={rank ?? "queue"}
        options={TABS}
        onChange={(tab) => onRank(tab === "queue" ? null : tab)}
      />
      <PageBar actions={phone ? <PhoneTools label="Week tools">{tools}</PhoneTools> : tools}>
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
          {rows.length > 0 && !rank ? <Stats rows={rows} reviews={reviews} votes={votes} /> : null}
          <div className="adm-toolbar">
            {rank ? (
              <p className="adm-secondary">
                {judge ? `${judge.name} voted for ${plural(judge.votes, "entry", "entries")}. Places count every judge.` : (
                  <>
                    {places[rank].size} of {plural(rows.length, "entry", "entries")}{" "}
                    {rank === "ai" ? "ranked by AI score" : `ranked by votes from ${plural(judges.length, "judge")}`}. Ties share a place.
                  </>
                )}
                {stackFilter && activeStackName ? ` Showing ${plural(visible.length, "entry", "entries")} with ${activeStackName}.` : ""}
              </p>
            ) : (
              <Segmented
                label="Submission status"
                value={filter}
                options={FILTERS.map(([value, label]) => ({ value, label, count: count(value) }))}
                onChange={setFilter}
              />
            )}
            <div className={cx("adm-toolbar-end", rank === "judges" && "adm-toolbar-judges")}>
              <SearchField label="App, builder, stack or reason" value={search} onChange={setSearch} />
              {stackOptions.length > 0 || stackFilter ? (
                <label className="adm-sort">
                  <span className="adm-sr">Filter by stack</span>
                  <select
                    className="adm-input"
                    value={stackFilter}
                    onChange={(event) => {
                      setStackFilter(event.target.value);
                      onItem(null);
                    }}
                  >
                    <option value="">All stacks</option>
                    {stackFilter && activeStackName && !stackOptions.some((option) => option.id === stackFilter) ? (
                      <option value={stackFilter}>{activeStackName} (0)</option>
                    ) : null}
                    {stackOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.name} ({option.count})
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {rank === "judges" && judges.length > 0 ? (
                <>
                  <Switch checked={showNames} onChange={(on) => setNames(on ? "on" : "off")}>Show who voted</Switch>
                  <label className="adm-sort">
                    <span className="adm-sr">Votes from</span>
                    <select className="adm-input" value={judgeId ?? ""} onChange={(event) => { setJudgeChoice(event.target.value); onItem(null); }}>
                      <option value="">All judges</option>
                      {judges.map(({ id, name, votes: cast }) => <option key={id} value={id}>{name}, {plural(cast, "vote")}</option>)}
                    </select>
                  </label>
                </>
              ) : null}
              {rank ? null : (
                <label className="adm-sort">
                  <span className="adm-sr">Sort by</span>
                  <select className="adm-input" value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
                    {ADMIN_SORT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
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
                  groups.map(({ key, label, icon, tone, rows: members }) => (
                    <ListGroup
                      key={key}
                      label={label}
                      icon={icon}
                      tone={tone}
                      count={members.length}
                      open={isOpen(key)}
                      onToggle={() =>
                        setClosed((current) => {
                          const next = new Set(current);
                          if (!next.delete(key)) next.add(key);
                          return next;
                        })
                      }
                    >
                      {members.map((row) => (
                        <ListItem
                          key={row.id}
                          selected={row.id === active?.id}
                          onSelect={() => onItem(row.id)}
                          icon={
                            rank ? <PlaceNumber place={places[rank].get(row.id)} />
                              : <RowIcon row={row} isPick={row.id === pick?.id} />
                          }
                          title={row.title}
                          meta={
                            showNames
                              ? votedBy(votes.get(row.id))
                              : rank
                                ? repeatNote(row) + rowNote(row, row.id === pick?.id) + team(row)
                                : queueMeta(row, sort)
                          }
                          right={
                            rank ? (
                              <RankScore
                                rank={rank}
                                review={reviews.get(row.id)}
                                votes={votes.get(row.id)?.count ?? 0}
                                other={places[rank === "ai" ? "judges" : "ai"].get(row.id)}
                              />
                            ) : <Scores review={reviews.get(row.id)} vote={votes.get(row.id)} />
                          }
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
              {pick && pickRow && !term && rank !== "judges" && (rank || filter === "all") ? (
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
                  rows={listed}
                  places={rank ? places[rank] : null}
                  showNames={showNames}
                  reviews={reviews}
                  votes={votes}
                  sort={rank === "judges" ? "votes" : (rank ?? sort)}
                  onSort={(next) => {
                    if (!rank) return setSort(next);
                    // In a ranking, AI and Votes switch tabs; date and stack sorts open the queue.
                    if (next !== "ai" && next !== "votes") setSort(next);
                    onRank(next === "ai" ? "ai" : next === "votes" ? "judges" : null);
                  }}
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

/** Ranked entries first, then the ones this kind of judge hasn't reached, then rejected ones. */
function rankedGroups(
  rank: "ai" | "judges",
  rows: ReadonlyArray<AdminSubmission>,
  places: ReadonlyMap<string, Place>,
): Array<Group> {
  const place = (row: AdminSubmission) => places.get(row.id)?.place ?? 0;
  const byPlace = [...rows].sort((a, b) => place(a) - place(b) || a.title.localeCompare(b.title));
  const live = byPlace.filter((row) => row.status !== "rejected");
  return [
    {
      key: "ranked",
      label: rank === "ai" ? "Ranked by AI" : "Ranked by judges",
      tone: "ok",
      icon: rank === "ai" ? Sparkles : Users,
      rows: live.filter((row) => places.has(row.id)),
    },
    {
      key: "unranked",
      label: rank === "ai" ? "No AI score yet" : "No judge votes yet",
      tone: "neutral",
      icon: CircleDashed,
      rows: live.filter((row) => !places.has(row.id)),
    },
    { key: "rejected", ...STAGE.rejected, rows: byPlace.filter((row) => row.status === "rejected") },
  ];
}

function votedBy(vote: JudgeVoteSummary | undefined) {
  if (!vote?.voters.length) return "Nobody yet";
  return <><span className="adm-sr">Votes from </span>{vote.voters.map((voter) => voter.name).join(", ")}</>;
}

function team(row: AdminSubmission): string {
  return row.teammateName ? `${row.builderName} and ${row.teammateName}` : row.builderName;
}

function queueMeta(row: AdminSubmission, sort: Sort): string {
  return repeatNote(row) + queueDetail(row, sort);
}

function repeatNote(row: AdminSubmission): string {
  return row.repeat ? `Also in ${weekLabel(row.repeat.weekId)} · ` : "";
}

function queueDetail(row: AdminSubmission, sort: Sort): string {
  if (sort === "stack") return `${team(row)} · ${partnerStackSummary(row.stack)}`;
  if (sort === "added_desc" || sort === "added_asc") {
    return `${team(row)} · Added ${formatDate(row.createdAt ?? row.updatedAt)}`;
  }
  if (sort === "recent") return `${team(row)} · Updated ${formatDate(row.updatedAt)}`;
  return team(row);
}

/** What the status icon would have said, when it isn't plain approved. */
function rowNote(row: AdminSubmission, isPick: boolean): string {
  if (row.weeklyWinner || row.grandWinner) return "Winner, ";
  if (row.status === "pending") return `${STAGE[stageOf(row)].label}, `;
  return isPick ? "AI pick, " : "";
}

function PlaceNumber({ place }: { place: Place | undefined }) {
  return (
    <span className="adm-place">
      {place ? <><span className="adm-sr">Place </span>{place.place}<span className="adm-sr">{place.tied ? ", tied" : ""}. </span></> : "–"}
    </span>
  );
}

function RankScore({ rank, review, votes, other }: {
  rank: "ai" | "judges";
  review: AiReview | undefined;
  votes: number;
  other: Place | undefined;
}) {
  return (
    <span className="adm-rankscore">
      <strong>{rank === "ai" ? scoreText(review) : plural(votes, "vote")}</strong>
      <span className="adm-muted">
        {rank === "ai"
          ? other ? `Judges ${ordinal(other.place)}` : "No votes"
          : other ? `AI ${ordinal(other.place)}` : "No AI score"}
      </span>
    </span>
  );
}

/** Both places side by side, on every entry. */
function Standing({ ai, judges }: { ai: Place | undefined; judges: Place | undefined }) {
  const parts = [["AI", ai], ["Judges", judges]] as const;
  const text = parts.flatMap(([label, place]) =>
    place ? [`${label} ${place.tied ? "tied " : ""}${ordinal(place.place)}`] : [],
  );
  return text.length > 0 ? <span className="adm-muted">{text.join(", ")}</span> : null;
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

function SubmissionTable({ rows, places, showNames, reviews, votes, sort, onSort, activeId, pickId, onSelect }: {
  rows: Array<AdminSubmission>;
  // Set in a ranking: numbers each row.
  places: ReadonlyMap<string, Place> | null;
  showNames: boolean;
  reviews: Map<string, AiReview>;
  votes: Map<string, JudgeVoteSummary>;
  sort: Sort;
  onSort: (sort: Sort) => void;
  activeId?: string;
  pickId?: string;
  onSelect: (id: string) => void;
}) {
  const sortable = (key: Sort, label: string, className: string, dir: "ascending" | "descending" = "descending") => (
    <th scope="col" className={className} aria-sort={sort === key ? dir : undefined}>
      <button type="button" onClick={() => onSort(key)}>
        {label}
        {sort === key ? (dir === "ascending" ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />) : null}
      </button>
    </th>
  );
  const byAdded = sort === "added_asc" || sort === "added_desc";
  return (
    <div className="adm-panel">
      <table className="adm-table adm-table-subs">
        <thead>
          <tr>
            <th scope="col">App</th>
            <th scope="col">Status</th>
            {sortable("ai", "AI", "adm-num")}
            {sortable("votes", "Votes", "adm-num adm-col-votes")}
            {sortable("stack", "Built with", "adm-col-stack", "ascending")}
            {byAdded ? (
              <th scope="col" className="adm-col-date" aria-sort={sort === "added_asc" ? "ascending" : "descending"}>
                <button type="button" onClick={() => onSort(sort === "added_asc" ? "added_desc" : "added_asc")}>
                  Added
                  {sort === "added_asc" ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />}
                </button>
              </th>
            ) : (
              sortable("recent", "Updated", "adm-col-date")
            )}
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
                  {places ? <PlaceNumber place={places.get(row.id)} /> : null}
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
                    {showNames ? <span className="adm-secondary">{votedBy(votes.get(row.id))}</span> : null}
                  </span>
                </span>
              </td>
              <td>
                <span className="adm-findings">
                  <StageStatus row={row} />
                  <RepeatStatus row={row} />
                </span>
              </td>
              <td className="adm-num">{scoreText(reviews.get(row.id))}</td>
              <td className="adm-num adm-col-votes">{votes.get(row.id)?.count ?? 0}</td>
              <td className="adm-secondary adm-col-stack">{stackNames(row.stack).join(", ") || "Not given"}</td>
              <td className="adm-muted adm-col-date">{formatDate(byAdded ? (row.createdAt ?? row.updatedAt) : row.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
