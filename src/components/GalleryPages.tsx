import { type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { Check, Play } from "lucide-react";
import { AuthBar } from "./AuthBar";
import { ProfileSettings } from "./ProfileSettings";
import { CommunityBar, CommunityNavLink } from "./Community";
import { DeadlineTimer } from "./DeadlineTimer";
import { GallerySearch } from "./GallerySearch";
import { Starfield } from "./Starfield";
import { ClosedDraft, useSubmissionDraft } from "./SubmissionDraft";
import { PARTNERS } from "../data/partners";
import { SCHEDULE_WEEKS } from "../data/schedule";
import { clockNow } from "../lib/clock";
import { closingStartsAt, deadlineLabelMs, isClosing } from "../lib/deadline";
import { arrangeGallery, searchGallery, searchTerms } from "../lib/gallerySearch";
import { draftForWeek, type DraftFields, type SubmissionDraft, writeDraft } from "../lib/submissionDraft";
import {
  GALLERY_SORT_OPTIONS,
  galleryCardTimes,
  isGallerySort,
  isKnownStackId,
  stackNameById,
  stackOptionsFor,
  type GalleryCardTime,
  type GallerySort,
} from "../lib/submissionFilters";
import { useWeekCards } from "../lib/useWeekCards";
import {
  convexHttpUrl,
  deleteMySubmissionRef,
  generateUploadUrlRef,
  listPublishedWinnersRef,
  meRef,
  mySubmissionsRef,
  perksListMineRef,
  upsertMySubmissionRef,
  weekWindowsRef,
  type Me,
  type MySubmission,
  type SubmissionStatus,
  type WeekWindows,
} from "../lib/convexApi";

const SCREENSHOT_MAX_BYTES = 5 * 1024 * 1024;

/** Partner names for stored stack ids, in homepage order. Unknown ids are skipped. */
export function stackNames(ids: ReadonlyArray<string>): Array<string> {
  return PARTNERS.filter((p) => ids.includes(p.id)).map((p) => p.name);
}

export const STATUS_LABEL: Record<SubmissionStatus, string> = {
  pending: "in review",
  approved: "in the gallery",
  rejected: "not approved",
};

export function weekLabel(weekId: string): string {
  return SCHEDULE_WEEKS.find((w) => w.id === weekId)?.label ?? weekId;
}

// The week a builder can submit to right now, or null between weeks.
function openWeekId(windows: WeekWindows, nowMs: number): string | null {
  if (windows.testOpenWeek !== null) return windows.testOpenWeek;
  return windows.weeks.find((w) => nowMs >= w.opensAt && nowMs < w.closesAt)?.weekId ?? null;
}

// The latest week that has opened, so the gallery starts on the newest entries.
export function latestStartedWeekId(windows: WeekWindows, nowMs: number): string {
  if (windows.testOpenWeek !== null) return windows.testOpenWeek;
  const started = windows.weeks.filter((w) => nowMs >= w.opensAt);
  return (started[started.length - 1] ?? windows.weeks[0]).weekId;
}

function formatPt(ms: number): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "long",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(ms)) + " PT";
}

interface SubPageProps {
  wide?: boolean;
  title: string;
  // Replaces the plain title heading, for pages that lead with more than text.
  heading?: ReactNode;
  convexConnected: boolean;
  children: ReactNode;
}

export function SubPage({ wide, title, heading, convexConnected, children }: SubPageProps) {
  return (
    <div className="page-shell sub-shell">
      <title>{title + " | Build Break"}</title>
      <Starfield />
      <main className={"page-container sub-page" + (wide ? " gallery-page" : "")}>
        <header className="sub-header">
          <a href="/" className="footer-link">← Build Break</a>
          <nav className="sub-nav" aria-label="Gallery navigation">
            <a href="/gallery" className="footer-link">Gallery</a>
            <CommunityNavLink className="footer-link" />
          </nav>
          {convexConnected ? <AuthBar /> : null}
        </header>
        {heading ?? <h1 className="sub-title">{title}</h1>}
        {convexConnected ? (
          children
        ) : (
          <p className="auth-muted">Connect Convex with npx convex dev to load this page.</p>
        )}
      </main>
    </div>
  );
}

export function LoadingLine({ text = "loading..." }: { text?: string }) {
  return (
    <code className="sub-loading">
      {text}
      <span className="cli-cursor" aria-hidden="true" />
    </code>
  );
}

export function GalleryPage({ convexConnected }: { convexConnected: boolean }) {
  return (
    <SubPage wide title="Gallery" convexConnected={convexConnected}>
      <CommunityBar />
      <GalleryBody />
    </SubPage>
  );
}

// The gallery tab that covers every week that has opened.
const ALL_WEEKS = "all";

function initialGalleryWeek(): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const param = params.get("week");
  if (param === "winners" || param === ALL_WEEKS) return param;
  if (param && SCHEDULE_WEEKS.some((w) => w.id === param)) return param;
  // A search link without a week looks everywhere.
  return params.get("q") ? ALL_WEEKS : null;
}

function initialGallerySort(): GallerySort {
  if (typeof window === "undefined") return "recent";
  const param = new URLSearchParams(window.location.search).get("sort");
  return isGallerySort(param) ? param : "recent";
}

function initialGalleryStack(): string {
  if (typeof window === "undefined") return "";
  const param = new URLSearchParams(window.location.search).get("stack");
  return isKnownStackId(param) ? param : "";
}

function initialGalleryQuery(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("q")?.trim().slice(0, 120) ?? "";
}

function updateGalleryUrl(patch: { week?: string | null; sort?: GallerySort; stack?: string; q?: string }) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (patch.week === null) url.searchParams.delete("week");
  else if (patch.week !== undefined) url.searchParams.set("week", patch.week);
  if (patch.q !== undefined) {
    if (!patch.q) url.searchParams.delete("q");
    else url.searchParams.set("q", patch.q);
  }
  if (patch.sort !== undefined) {
    if (patch.sort === "recent") url.searchParams.delete("sort");
    else url.searchParams.set("sort", patch.sort);
  }
  if (patch.stack !== undefined) {
    if (!patch.stack) url.searchParams.delete("stack");
    else url.searchParams.set("stack", patch.stack);
  }
  window.history.replaceState(null, "", url.pathname + url.search);
}

// Refresh at the next open, countdown or close boundary and when a backgrounded tab wakes.
export function useWeekClock(windows: WeekWindows | undefined) {
  const [now, setNow] = useState(clockNow);
  useEffect(() => {
    const refresh = () => setNow(clockNow());
    const next = windows?.weeks
      .flatMap(w => [w.opensAt, closingStartsAt(w.closesAt), w.closesAt])
      .find(at => at > now);
    const timer = next && window.setTimeout(refresh, Math.min(2147483647, Math.max(1, next - clockNow())));
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [now, windows]);
  return now;
}

// Uses the close time the server enforces, so the clock hits zero when the form shuts.
function ClosingPanel({ windows, now, children }: { windows: WeekWindows; now: number; children?: ReactNode }) {
  const week = windows.weeks.find((w) => w.weekId === openWeekId(windows, now));
  if (!week || !isClosing(week.closesAt, now)) return null;
  return (
    <section className="countdown-panel deadline-panel" aria-label="Submission deadline">
      <DeadlineTimer weekLabel={weekLabel(week.weekId)} closesAt={week.closesAt}>
        {children}
      </DeadlineTimer>
    </section>
  );
}

function ClosedNotice({ windows, now }: { windows: WeekWindows; now: number }) {
  const next = windows.weeks.find(w => w.opensAt > now);
  return (
    <p className="sub-empty" role="status">
      {next ? `Submissions are closed. ${weekLabel(next.weekId)} opens ${formatPt(next.opensAt)}.`
        : "Build Break submissions are closed. Thanks for building."}
    </p>
  );
}

function GalleryBody() {
  const windows = useQuery(weekWindowsRef, {});
  const now = useWeekClock(windows);
  const [picked, setPicked] = useState<string | null>(initialGalleryWeek);
  const [sort, setSort] = useState<GallerySort>(initialGallerySort);
  const [stackFilter, setStackFilter] = useState<string>(initialGalleryStack);
  const [query, setQuery] = useState<string>(initialGalleryQuery);
  const [searchOpen, setSearchOpen] = useState(query !== "");
  // The tab to go back to when search closes. Undefined once the visitor picks another tab.
  const tabBeforeSearch = useRef<string | null | undefined>(undefined);
  const publishedWinners = useQuery(listPublishedWinnersRef, {});
  const isWinnersTab = picked === "winners";
  const isAllTab = picked === ALL_WEEKS;
  const latestWeekId = windows ? latestStartedWeekId(windows, now) : null;
  const weekId = isWinnersTab || isAllTab ? null : (picked ?? latestWeekId);
  const openedWeekIds = (windows?.weeks ?? [])
    .filter((w) => now >= w.opensAt || w.weekId === windows?.testOpenWeek)
    .map((w) => w.weekId);
  const { cards, total: count } = useWeekCards(isAllTab ? openedWeekIds : weekId ? [weekId] : []);

  const terms = useMemo(() => searchTerms(query), [query]);
  const searching = terms.length > 0;
  const matches = useMemo(() => (cards ? searchGallery(cards, terms) : undefined), [cards, terms]);
  const stackOptions = useMemo(() => stackOptionsFor(matches ?? []), [matches]);
  const visibleCards = useMemo(
    () => (matches ? arrangeGallery(matches, { terms, sort, stackId: stackFilter }) : undefined),
    [matches, terms, sort, stackFilter],
  );
  const visibleWinners = useMemo(
    () => (publishedWinners ? searchGallery(publishedWinners, terms) : undefined),
    [publishedWinners, terms],
  );
  const activeStackName = stackFilter ? stackNameById(stackFilter) : null;
  const hasFilters = sort !== "recent" || stackFilter !== "";
  const scopeLabel = isWinnersTab ? "Winners" : weekId ? weekLabel(weekId) : "All weeks";

  // Wait for a pause in typing: Safari blocks pages that rewrite the URL on every key.
  useEffect(() => {
    const timer = window.setTimeout(() => updateGalleryUrl({ q: query.trim() }), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  function selectWeek(id: string) {
    tabBeforeSearch.current = undefined;
    setPicked(id);
    updateGalleryUrl({ week: id });
  }

  // Search starts across every week. The tabs narrow it from there.
  function openSearch() {
    setSearchOpen(true);
    if (isAllTab) return;
    tabBeforeSearch.current = picked;
    setPicked(ALL_WEEKS);
    updateGalleryUrl({ week: ALL_WEEKS });
  }

  function closeSearch() {
    setSearchOpen(false);
    setQuery("");
    const previous = tabBeforeSearch.current;
    if (previous === undefined) return;
    tabBeforeSearch.current = undefined;
    setPicked(previous);
    updateGalleryUrl({ week: previous });
  }

  function changeSort(next: GallerySort) {
    setSort(next);
    updateGalleryUrl({ sort: next });
  }

  function changeStack(next: string) {
    setStackFilter(next);
    updateGalleryUrl({ stack: next });
  }

  function resetFilters() {
    setSort("recent");
    setStackFilter("");
    updateGalleryUrl({ sort: "recent", stack: "" });
  }

  if (!windows || latestWeekId === null) return <LoadingLine />;

  const hasPublishedWinners = (publishedWinners?.length ?? 0) > 0;

  return (
    <>
      {!openWeekId(windows, now) && <ClosedNotice windows={windows} now={now} />}
      <ClosingPanel windows={windows} now={now}>
        <a className="deadline-link" href="/submit">
          Submit your app <span aria-hidden="true">→</span>
        </a>
      </ClosingPanel>
      <div className="gallery-week-row">
        <div className="week-tabs" role="tablist" aria-label="Weeks">
          {hasPublishedWinners || isWinnersTab ? (
            <button
              type="button"
              role="tab"
              aria-selected={isWinnersTab}
              className={"week-tab week-tab-winner" + (isWinnersTab ? " week-tab-active" : "")}
              onClick={() => selectWeek("winners")}
            >
              Winners
            </button>
          ) : null}
          <button
            type="button"
            role="tab"
            aria-selected={isAllTab}
            className={"week-tab" + (isAllTab ? " week-tab-active" : "")}
            onClick={() => selectWeek(ALL_WEEKS)}
          >
            All weeks
          </button>
          {SCHEDULE_WEEKS.map((week) => (
            <button
              key={week.id}
              type="button"
              role="tab"
              aria-selected={week.id === weekId}
              className={"week-tab" + (week.id === weekId ? " week-tab-active" : "")}
              onClick={() => selectWeek(week.id)}
            >
              {week.label}
            </button>
          ))}
        </div>
        <output className="gallery-count" aria-live="polite" aria-atomic="true">
          {isWinnersTab ? (
            <>
              Winners · <strong>{visibleWinners?.length ?? "…"}</strong>{" "}
              {searching && publishedWinners ? `of ${publishedWinners.length} ` : ""}announced
            </>
          ) : (searching || stackFilter) && visibleCards !== undefined && count ? (
            <>
              {scopeLabel} · <strong>{visibleCards.length}</strong> of {count}{" "}
              {count === 1 ? "submission" : "submissions"}
            </>
          ) : (
            <>
              {scopeLabel} · <strong>{count ?? "…"}</strong> {count === 1 ? "submission" : "submissions"}
            </>
          )}
        </output>
        <a
          className="footer-link gallery-markdown-link"
          href={convexHttpUrl(weekId ? `/gallery/${weekId}.md` : "/gallery.md")}
          target="_blank"
          rel="noreferrer"
        >
          View Markdown
        </a>
      </div>

      <div className="gallery-filters" role="region" aria-label="Search, filter and sort submissions">
        <GallerySearch
          open={searchOpen}
          query={query}
          scope={scopeLabel}
          onOpen={openSearch}
          onClose={closeSearch}
          onChange={setQuery}
        />
        {/* Kept while a week loads, so the controls don't jump when switching tabs. */}
        {!isWinnersTab && (cards === undefined || cards.length > 0) ? (
          <>
            <label className="gallery-filter">
              <span className="gallery-filter-label">Sort</span>
              <select
                className="gallery-select"
                aria-label="Sort submissions"
                value={sort}
                onChange={(event) => changeSort(event.target.value as GallerySort)}
              >
                {GALLERY_SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {searching && option.value === "recent" ? "Best match" : option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="gallery-filter">
              <span className="gallery-filter-label">Stack</span>
              <select
                className="gallery-select"
                aria-label="Filter by stack used"
                value={stackFilter}
                onChange={(event) => changeStack(event.target.value)}
              >
                <option value="">All stacks</option>
                {stackFilter && activeStackName && !stackOptions.some((o) => o.id === stackFilter) ? (
                  <option value={stackFilter}>{activeStackName} (0)</option>
                ) : null}
                {stackOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name} ({option.count})
                  </option>
                ))}
              </select>
            </label>
            {hasFilters ? (
              <button type="button" className="auth-button gallery-filter-reset" onClick={resetFilters}>
                Reset
              </button>
            ) : null}
          </>
        ) : null}
      </div>

      {isWinnersTab ? (
        publishedWinners === undefined || visibleWinners === undefined ? (
          <LoadingLine />
        ) : publishedWinners.length === 0 ? (
          <div className="gallery-empty">
            <p className="gallery-empty-title">Winners have not been announced yet</p>
            <p className="gallery-empty-copy">
              Published weekly winners and the Grand Prize winner will appear here.
            </p>
          </div>
        ) : visibleWinners.length === 0 ? (
          <NoMatches query={query} within=" in Winners">
            <button type="button" className="auth-button auth-button-primary" onClick={() => selectWeek(ALL_WEEKS)}>
              Search all weeks
            </button>
          </NoMatches>
        ) : (
          <ul className="gallery-grid">
            {visibleWinners.map((winner) => (
              <ProjectCard
                key={winner.slotKey + "-" + winner.id}
                project={winner}
                winnerBadge={
                  winner.kind === "grand"
                    ? "Grand Prize Winner"
                    : `${weekLabel(winner.weekId)} Winner`
                }
                byline={
                  <p className="gallery-card-by">
                    <img
                      className="auth-avatar"
                      src={winner.builderAvatarUrl ?? "/favicon.svg"}
                      alt=""
                      width={18}
                      height={18}
                      referrerPolicy="no-referrer"
                    />
                    <span>
                      {winner.builderUsername ? (
                        <a className="builder-link" href={profilePath(winner.builderUsername)}>
                          {winner.builderName}
                        </a>
                      ) : (
                        winner.builderName
                      )}
                      {winner.xHandle ? <> <XLink handle={winner.xHandle} /></> : null}
                      {winner.teammateName ? " + " + winner.teammateName : ""}
                      {winner.teammate ? <> <XLink handle={winner.teammate} /></> : null}
                    </span>
                  </p>
                }
              />
            ))}
          </ul>
        )
      ) : cards === undefined || visibleCards === undefined ? (
        <LoadingLine />
      ) : cards.length === 0 ? (
        <GalleryEmpty
          weekId={weekId ?? latestWeekId}
          opensAt={windows.weeks.find((w) => w.weekId === (weekId ?? latestWeekId))?.opensAt ?? null}
          testOpen={windows.testOpenWeek === (weekId ?? latestWeekId)}
        />
      ) : visibleCards.length === 0 && searching ? (
        <NoMatches
          query={query}
          within={(weekId ? ` in ${weekLabel(weekId)}` : "") + (activeStackName ? ` with ${activeStackName}` : "")}
        >
          {matches && matches.length > 0 ? (
            <button type="button" className="auth-button auth-button-primary" onClick={() => changeStack("")}>
              Search all stacks
            </button>
          ) : weekId ? (
            <button type="button" className="auth-button auth-button-primary" onClick={() => selectWeek(ALL_WEEKS)}>
              Search all weeks
            </button>
          ) : null}
        </NoMatches>
      ) : visibleCards.length === 0 ? (
        <div className="gallery-empty">
          <p className="gallery-empty-title">
            No {weekId ? weekLabel(weekId) + " " : ""}submissions match {activeStackName ?? "that stack"}
          </p>
          <p className="gallery-empty-copy">
            Try another partner stack or view every approved project
            {weekId ? ` in ${weekLabel(weekId)}` : ""}.
          </p>
          <button type="button" className="auth-button auth-button-primary" onClick={() => changeStack("")}>
            Show all {weekId ? weekLabel(weekId) + " " : ""}projects
          </button>
        </div>
      ) : (
        <ul className="gallery-grid">
          {visibleCards.map((card) => (
            <ProjectCard
              key={card.id}
              project={card}
              eyebrow={isAllTab ? weekLabel(card.weekId) : undefined}
              times={galleryCardTimes(card.createdAt, card.updatedAt)}
              winnerBadge={
                card.isGrandWinner
                  ? "Grand Prize Winner"
                  : card.isWeeklyWinner
                    ? `${weekLabel(card.weekId)} Winner`
                    : undefined
              }
              byline={
                <p className="gallery-card-by">
                  <img
                    className="auth-avatar"
                    src={card.builderAvatarUrl ?? "/favicon.svg"}
                    alt=""
                    width={18}
                    height={18}
                    referrerPolicy="no-referrer"
                  />
                  <span>
                    {card.builderUsername ? (
                      <a className="builder-link" href={profilePath(card.builderUsername)}>
                        {card.builderName}
                      </a>
                    ) : (
                      card.builderName
                    )}
                    {card.xHandle ? <> <XLink handle={card.xHandle} /></> : null}
                    {card.teammateName ? " + " + card.teammateName : ""}
                    {card.teammate ? <> <XLink handle={card.teammate} /></> : null}
                  </span>
                </p>
              }
            />
          ))}
        </ul>
      )}
    </>
  );
}

export function profilePath(username: string): string {
  return "/profile/" + encodeURIComponent(username);
}

interface ProjectCardProject {
  title: string;
  summary: string;
  demoUrl: string;
  repoUrl: string;
  stack: Array<string>;
  screenshotUrl: string | null;
  videoUrl: string | null;
}

interface ProjectCardProps {
  project: ProjectCardProject;
  // Small line above the title, such as the week on a profile.
  eyebrow?: string;
  // When it was added and last updated, shown under the stack line.
  times?: ReadonlyArray<GalleryCardTime>;
  // Optional published winner label shown in star gold.
  winnerBadge?: string;
  // Who built it: the builder on the gallery, the teammate on a profile.
  byline?: ReactNode;
}

/** One approved project. Shared by the gallery and public profiles so both stay in step. */
export function ProjectCard({ project, eyebrow, times, winnerBadge, byline }: ProjectCardProps) {
  return (
    <li className={"gallery-card" + (winnerBadge ? " gallery-card-winner" : "")}>
      {project.screenshotUrl ? (
        <img className="gallery-shot" src={project.screenshotUrl} alt="" loading="lazy" />
      ) : (
        <span className="gallery-shot gallery-initials" aria-hidden="true">
          {Array.from(project.title).slice(0, 2).join("").toUpperCase()}
        </span>
      )}
      {winnerBadge ? <span className="status-chip status-winner gallery-winner-badge">{winnerBadge}</span> : null}
      {eyebrow ? <p className="gallery-card-eyebrow">{eyebrow}</p> : null}
      <h2 className="gallery-card-title">{project.title}</h2>
      <p className="gallery-card-summary">{project.summary}</p>
      {byline}
      {project.stack.length > 0 ? (
        <p className="gallery-card-stack">Built with {stackNames(project.stack).join(", ")}</p>
      ) : null}
      {times && times.length > 0 ? (
        <p className="gallery-card-meta">
          {times.map((time) => (
            <span key={time.label}>
              {time.label} <time dateTime={new Date(time.at).toISOString()}>{time.text}</time>
            </span>
          ))}
        </p>
      ) : null}
      <p className="gallery-card-links">
        <a href={project.demoUrl} target="_blank" rel="noreferrer">Live app</a>
        {project.videoUrl ? (
          <a
            className="gallery-video-link"
            href={project.videoUrl}
            target="_blank"
            rel="noreferrer"
            aria-label={"Video demo of " + project.title}
          >
            <Play size={14} aria-hidden="true" />
            Video
          </a>
        ) : null}
        <a href={project.repoUrl} target="_blank" rel="noreferrer">GitHub repo</a>
      </p>
    </li>
  );
}

/** X profile link. The handle is validated on the server to letters, numbers and underscores. */
export function XLink({ handle }: { handle: string }) {
  return (
    <a className="handle-link" href={"https://x.com/" + handle} target="_blank" rel="noreferrer">
      @{handle}
    </a>
  );
}

interface NoMatchesProps {
  query: string;
  // Ends the heading with where the search looked, such as " in Week 2".
  within: string;
  children: ReactNode;
}

function NoMatches({ query, within, children }: NoMatchesProps) {
  return (
    <div className="gallery-empty">
      <p className="gallery-empty-title gallery-no-match">
        No matches for “{query.trim()}”{within}
      </p>
      <p className="gallery-empty-copy">
        Search looks at app names, descriptions, builders, teammates, handles, links and partners.
      </p>
      {children}
    </div>
  );
}

interface GalleryEmptyProps {
  weekId: string;
  opensAt: number | null;
  testOpen: boolean;
}

// Shown until an admin approves the first project for a week.
function GalleryEmpty({ weekId, opensAt, testOpen }: GalleryEmptyProps) {
  const notOpenYet = !testOpen && opensAt !== null && Date.now() < opensAt;
  if (notOpenYet && opensAt !== null) {
    return (
      <div className="gallery-empty">
        <p className="gallery-empty-title">{weekLabel(weekId)} hasn't started</p>
        <p className="gallery-empty-copy">It opens {formatPt(opensAt)}.</p>
      </div>
    );
  }
  return (
    <div className="gallery-empty">
      <p className="gallery-empty-title">{weekLabel(weekId)} projects are in review</p>
      <p className="gallery-empty-copy">
        Every submission is checked before it goes in the gallery. Approved projects show
        up here.
      </p>
      <a className="auth-button auth-button-primary" href="/submit">
        Submit your app
      </a>
    </div>
  );
}

export function ProfilePage({ convexConnected }: { convexConnected: boolean }) {
  return (
    <SubPage title="Profile" convexConnected={convexConnected}>
      <ProfileBody />
    </SubPage>
  );
}

function ProfileBody() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(meRef, isAuthenticated ? {} : "skip");
  const mine = useQuery(mySubmissionsRef, isAuthenticated ? {} : "skip");
  const perks = useQuery(perksListMineRef, isAuthenticated ? {} : "skip");

  if (isLoading) return <LoadingLine />;
  if (!isAuthenticated) {
    return <p className="sub-empty">Log in to see your submissions.</p>;
  }
  if (me === undefined || mine === undefined) return <LoadingLine />;

  return (
    <>
      <p className="profile-who">
        <img
          className="auth-avatar"
          src={me?.avatarUrl ?? "/favicon.svg"}
          alt=""
          width={28}
          height={28}
          referrerPolicy="no-referrer"
        />
        <span>{me?.name}</span>
        <span className="auth-muted">
          signed in with {me?.provider === "github" ? "GitHub" : "Google"}
        </span>
        {me?.isAdmin ? (
          <a className="status-chip status-admin" href="/admin">admin</a>
        ) : null}
      </p>
      <ul className="profile-weeks">
        {SCHEDULE_WEEKS.map((week) => {
          const row = mine.find((s) => s.weekId === week.id);
          return (
            <li key={week.id} className="profile-week">
              <span className="profile-week-label">
                {week.label} <span className="auth-muted">{week.dates}</span>
              </span>
              {row ? (
                <span className="profile-week-entry">
                  <a href={row.demoUrl} target="_blank" rel="noreferrer">{row.title}</a>
                  <span className={"status-chip status-" + row.status}>
                    {STATUS_LABEL[row.status]}
                  </span>
                </span>
              ) : (
                <span className="auth-muted">No submission yet</span>
              )}
            </li>
          );
        })}
      </ul>
      <a className="auth-button auth-button-primary profile-submit" href="/submit">
        Submit or edit this week's app
      </a>
      <ProfileSettings />
      {perks && perks.length > 0 ? (
        <section className="profile-perks" aria-label="Participant perks">
          <h2 className="email-heading">Participant perks</h2>
          <p className="auth-muted">For Build Break participants. Please don't share the codes.</p>
          <ul className="profile-weeks">
            {perks.map((perk) => (
              <li key={perk.id} className="profile-week profile-perk">
                <span className="profile-week-label">{perk.partner}</span>
                <span className="profile-perk-offer">{perk.offer}</span>
                <span className="auth-muted">{perk.howToClaim}</span>
                {perk.code ? (
                  <span className="auth-muted">
                    Code <code className="email-code">{perk.code}</code>
                  </span>
                ) : null}
                {perk.claimUrl ? (
                  <span className="profile-week-entry">
                    <a href={perk.claimUrl} target="_blank" rel="noreferrer">
                      Claim at {perk.claimUrl.replace(/^https:\/\//, "").replace(/\/$/, "")}
                    </a>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

export function SubmitPage({ convexConnected }: { convexConnected: boolean }) {
  return (
    <SubPage title="Submit" convexConnected={convexConnected}>
      <SubmitBody />
    </SubPage>
  );
}

interface SubmitClosedProps {
  windows: WeekWindows;
  now: number;
  // The signed-in builder, or null while signed out or loading.
  account: string | null;
  mine: Array<MySubmission> | undefined;
}

function SubmitClosed({ windows, now, account, mine }: SubmitClosedProps) {
  const saved = useSubmissionDraft(account);
  const closed = windows.weeks.filter((week) => week.closesAt <= now).at(-1);
  const upcoming = windows.weeks.find((week) => week.opensAt > now);
  const draft = closed && mine ? draftForWeek(saved, closed.weekId, mine) : null;
  return (
    <>
      <ClosedMessage windows={windows} now={now} />
      {account !== null && draft ? (
        <ClosedDraft
          account={account}
          draft={draft}
          stackNames={stackNames(draft.fields.stack)}
          weekLabel={weekLabel(draft.weekId)}
          nextWeekLabel={upcoming ? weekLabel(upcoming.weekId) : null}
        />
      ) : null}
    </>
  );
}

function ClosedMessage({ windows, now }: { windows: WeekWindows; now: number }) {
  const nextIndex = windows.weeks.findIndex((week) => week.opensAt > now);
  // Before kickoff and after the finale there is no pair of adjacent weeks.
  if (nextIndex < 1) return <ClosedNotice windows={windows} now={now} />;

  const previous = windows.weeks[nextIndex - 1];
  const next = windows.weeks[nextIndex];
  return (
    <section className="submit-closed" aria-labelledby="submit-closed-title">
      <h2 id="submit-closed-title">{weekLabel(previous.weekId)} submissions are closed</h2>
      <p>
        We’ll announce the {weekLabel(next.weekId)} prize and reopen submissions on{" "}
        <time dateTime={new Date(next.opensAt).toISOString()}>{formatPt(next.opensAt)}.</time>
      </p>
      <a className="footer-link" href={`/gallery?week=${previous.weekId}`}>
        Browse {weekLabel(previous.weekId)} projects <span aria-hidden="true">→</span>
      </a>
    </section>
  );
}

// Drafts are filed under the profile name, which is unique, with a fallback for older accounts.
function draftAccount(me: Me | null | undefined): string | null {
  return me ? (me.username ?? `${me.provider}:${me.name}`) : null;
}

function SubmitBody() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const windows = useQuery(weekWindowsRef, {});
  const mine = useQuery(mySubmissionsRef, isAuthenticated ? {} : "skip");
  const me = useQuery(meRef, isAuthenticated ? {} : "skip");
  const account = draftAccount(me);
  const draft = useSubmissionDraft(account);
  // Bumped by "Start over" to rebuild the form without the draft.
  const [formVersion, setFormVersion] = useState(0);

  const now = useWeekClock(windows);
  if (isLoading || !windows) return <LoadingLine />;
  const weekId = openWeekId(windows, now);
  if (!weekId) return <SubmitClosed windows={windows} now={now} account={account} mine={mine} />;
  if (!isAuthenticated) {
    return (
      <>
        <ClosingPanel windows={windows} now={now} />
        <p className="sub-empty">
          Log in or sign up to submit your app. Use the buttons at the top of this page.
        </p>
      </>
    );
  }
  if (mine === undefined || me === undefined) return <LoadingLine />;

  const closesAt = windows.weeks.find((w) => w.weekId === weekId)?.closesAt ?? null;
  const existing = mine.find((s) => s.weekId === weekId) ?? null;
  // Keyed by account, week and "Start over", not by save: remounting on each save would wipe the "Saved" confirmation.
  return (
    <>
      <ClosingPanel windows={windows} now={now} />
      <SubmitForm
        key={`${account}:${weekId}:${formVersion}`}
        account={account}
        draft={draftForWeek(draft, weekId, mine)}
        onStartOver={() => {
          if (account !== null) writeDraft(account, null);
          setFormVersion((version) => version + 1);
        }}
        weekId={weekId}
        closesAt={closesAt}
        existing={existing}
        previous={[...mine].sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null}
      />
    </>
  );
}

interface SubmitFormProps {
  account: string | null;
  // Unsubmitted text from this browser. Only read when the form first shows.
  draft: SubmissionDraft | null;
  onStartOver: () => void;
  weekId: string;
  closesAt: number | null;
  existing: MySubmission | null;
  // The builder's latest submission from any week, to prefill their own links.
  previous: MySubmission | null;
}

function SubmitForm({ account, draft, onStartOver, weekId, closesAt, existing, previous }: SubmitFormProps) {
  const generateUploadUrl = useMutation(generateUploadUrlRef);
  const upsert = useMutation(upsertMySubmissionRef);
  const remove = useMutation(deleteMySubmissionRef);

  const [restored, setRestored] = useState(draft);
  const [start] = useState<DraftFields>(() => draft?.fields ?? {
    title: existing?.title ?? "",
    summary: existing?.summary ?? "",
    demoUrl: existing?.demoUrl ?? "",
    repoUrl: existing?.repoUrl ?? "",
    videoUrl: existing?.videoUrl ?? "",
    xHandle: existing?.xHandle ?? previous?.xHandle ?? "",
    linkedinUrl: existing?.linkedinUrl ?? previous?.linkedinUrl ?? "",
    teammateName: existing?.teammateName ?? "",
    teammate: existing?.teammate ?? "",
    teammateLinkedinUrl: existing?.teammateLinkedinUrl ?? "",
    teammateEmail: existing?.teammateEmail ?? "",
    // Convex is the one required piece, so a new or older submission starts with it ticked.
    stack: existing && existing.stack.length > 0 ? existing.stack : ["convex"],
  });
  const [title, setTitle] = useState(start.title);
  const [summary, setSummary] = useState(start.summary);
  const [demoUrl, setDemoUrl] = useState(start.demoUrl);
  const [repoUrl, setRepoUrl] = useState(start.repoUrl);
  const [xHandle, setXHandle] = useState(start.xHandle);
  const [linkedinUrl, setLinkedinUrl] = useState(start.linkedinUrl);
  const [teammateName, setTeammateName] = useState(start.teammateName);
  const [teammate, setTeammate] = useState(start.teammate);
  const [teammateLinkedinUrl, setTeammateLinkedinUrl] = useState(start.teammateLinkedinUrl);
  const [teammateEmail, setTeammateEmail] = useState(start.teammateEmail);
  const [stack, setStack] = useState(start.stack);
  const [videoUrl, setVideoUrl] = useState(start.videoUrl);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [imageRemoved, setImageRemoved] = useState(false);
  const savedImage = imageRemoved ? null : (existing?.screenshotUrl ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  // Keep every edit in this browser as it's typed, so nothing is lost when the week closes.
  const dirty = useRef(false);
  const basedOn = existing?.updatedAt ?? null;
  const hadImage = file !== null;
  useEffect(() => {
    if (account === null || !dirty.current) return;
    writeDraft(account, {
      weekId,
      basedOn,
      hadImage,
      fields: {
        title, summary, demoUrl, repoUrl, videoUrl, xHandle, linkedinUrl,
        teammateName, teammate, teammateLinkedinUrl, teammateEmail, stack,
      },
    });
  }, [
    account, weekId, basedOn, hadImage, title, summary, demoUrl, repoUrl, videoUrl, xHandle,
    linkedinUrl, teammateName, teammate, teammateLinkedinUrl, teammateEmail, stack,
  ]);

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function toggleStack(id: string, on: boolean) {
    setStack((current) => (on ? [...current, id] : current.filter((x) => x !== id)));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (file && (!file.type.startsWith("image/") || file.size > SCREENSHOT_MAX_BYTES)) {
      setError("The image has to be under 5 MB, like a PNG or JPG.");
      return;
    }
    setSaving(true);
    dirty.current = false;
    let submitted = false;
    try {
      let screenshotId = imageRemoved ? undefined : (existing?.screenshotId ?? undefined);
      if (file) {
        const uploadUrl = await generateUploadUrl({});
        const response = await fetch(uploadUrl, {
          method: "POST",
          headers: { "Content-Type": file.type },
          body: file,
        });
        if (!response.ok) throw new Error("upload failed");
        const body: unknown = await response.json();
        if (
          typeof body !== "object" ||
          body === null ||
          !("storageId" in body) ||
          typeof body.storageId !== "string"
        ) {
          throw new Error("upload failed");
        }
        screenshotId = body.storageId;
      }
      const result = await upsert({
        weekId,
        title,
        summary,
        demoUrl,
        repoUrl,
        xHandle: xHandle.trim() || undefined,
        linkedinUrl: linkedinUrl.trim() || undefined,
        teammateName: teammateName.trim() || undefined,
        teammate: teammate.trim() || undefined,
        teammateLinkedinUrl: teammateLinkedinUrl.trim() || undefined,
        teammateEmail: teammateEmail.trim() || undefined,
        stack,
        screenshotId,
        videoUrl: videoUrl.trim() || undefined,
      });
      if (result.status === "error") {
        setError(result.message);
      } else {
        submitted = true;
        // Text typed while this was saving is newer than what was sent, so it stays a draft.
        if (account !== null && !dirty.current) writeDraft(account, null);
        setRestored(null);
        setFile(null);
        setImageRemoved(false);
        setSaved(true);
      }
    } catch (cause) {
      console.error("Submission failed:", cause);
      setError("Couldn't save your submission. Try again.");
    } finally {
      if (!submitted) dirty.current = true;
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm("Remove your submission for " + weekLabel(weekId) + "?")) return;
    setError(null);
    try {
      await remove({ weekId });
      dirty.current = false;
      if (account !== null) writeDraft(account, null);
      setRestored(null);
    } catch (cause) {
      console.error("Delete failed:", cause);
      setError("Couldn't remove your submission. Try again.");
    }
  }

  return (
    <form
      className="signup-card submit-card"
      onSubmit={handleSubmit}
      // An effect on the fields would also fire when a save clears the file, hiding "Saved".
      onChange={() => {
        dirty.current = true;
        setSaved(false);
      }}
      noValidate
    >
      <div className="signup-header">
        <h2 className="signup-title">
          {existing ? "Edit your " : "Submit to "}
          {weekLabel(weekId)}
          {existing ? " app" : ""}
        </h2>
        {existing ? (
          <span className={"status-chip status-" + existing.status}>
            {STATUS_LABEL[existing.status]}
          </span>
        ) : null}
      </div>
      <p className="submit-note">
        One app per week, solo or a team of two. Add a build log to your repo.
        {closesAt !== null ? " You can edit until " + formatPt(deadlineLabelMs(closesAt)) + "." : ""} Saving
        an edit sends it back to review.
      </p>
      {restored ? (
        <div className="draft-restored">
          <p role="status">
            We restored what you typed{restored.weekId === weekId ? "" : ` for ${weekLabel(restored.weekId)}`}. It
            isn’t submitted yet.{restored.hadImage ? " Add your image again." : ""}
          </p>
          <button
            type="button"
            className="success-reset"
            onClick={() => {
              if (window.confirm("Clear what we restored? You can't get it back.")) onStartOver();
            }}
          >
            Start over
          </button>
        </div>
      ) : null}

      <div className="field-group">
        <label className="field-label" htmlFor="sub-title">App name</label>
        <input
          id="sub-title"
          className="field-input"
          type="text"
          maxLength={80}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="sub-summary">One-line summary</label>
        <textarea
          id="sub-summary"
          className="field-input field-textarea"
          maxLength={280}
          rows={3}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          required
        />
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="sub-demo">Live URL</label>
        <input
          id="sub-demo"
          className="field-input"
          type="url"
          inputMode="url"
          placeholder="https://yourapp.com"
          value={demoUrl}
          onChange={(e) => setDemoUrl(e.target.value)}
          required
        />
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="sub-repo">Public GitHub repo</label>
        <input
          id="sub-repo"
          className="field-input"
          type="url"
          inputMode="url"
          placeholder="https://github.com/you/app"
          value={repoUrl}
          onChange={(e) => setRepoUrl(e.target.value)}
          required
        />
      </div>

      <div className="field-group">
        <span className="field-label" id="sub-shot-label">App image (optional)</span>
        {/* The native picker stays in the DOM for keyboard and screen readers; the
            label is the visible button so it matches the rest of the site. */}
        <div className="file-pick">
          <input
            id="sub-shot"
            className="file-pick-input"
            type="file"
            accept="image/*"
            aria-labelledby="sub-shot-label"
            aria-describedby="sub-shot-note"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              // Lets the same file be picked again after Remove.
              e.target.value = "";
            }}
          />
          <label className="auth-button file-pick-button" htmlFor="sub-shot">
            {file || savedImage ? "Replace image" : "Choose image"}
          </label>
          {file || savedImage ? (
            <button
              type="button"
              className="auth-button"
              onClick={() => {
                setSaved(false);
                if (file) setFile(null);
                else setImageRemoved(true);
              }}
            >
              Remove image
            </button>
          ) : null}
          <span className="file-pick-name">
            {file ? file.name : savedImage ? "Current image below" : "No image chosen"}
          </span>
        </div>
        {preview ?? savedImage ? (
          <img className="submit-shot-preview" src={preview ?? savedImage ?? undefined} alt="Your app image" />
        ) : null}
        <p className="submit-note" id="sub-shot-note">
          One image, under 5 MB. It's the picture on your gallery card, and wide images fit best.
        </p>
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="sub-video">Demo video link (optional)</label>
        <input
          id="sub-video"
          className="field-input"
          type="url"
          inputMode="url"
          maxLength={300}
          placeholder="https://youtube.com/watch?v=..."
          aria-describedby="sub-video-note"
          value={videoUrl}
          onChange={(e) => setVideoUrl(e.target.value)}
        />
        <p className="submit-note" id="sub-video-note">
          YouTube, Vimeo, Loom or Google Drive. Keep it to 3 minutes or less, and make sure
          anyone with the link can watch.
        </p>
      </div>

      <fieldset className="field-group stack-field">
        <legend className="field-label">Built with: Convex plus at least one partner</legend>
        <div className="stack-grid">
          {PARTNERS.map((partner) => {
            const on = stack.includes(partner.id);
            return (
              <label className="checkbox-row stack-row" key={partner.id}>
                <input
                  className="checkbox-native"
                  type="checkbox"
                  checked={on}
                  onChange={(e) => toggleStack(partner.id, e.target.checked)}
                />
                <span className={`checkbox-box ${on ? "checked" : ""}`} aria-hidden="true">
                  {on ? <Check size={12} strokeWidth={3} /> : null}
                </span>
                <span className="checkbox-text">{partner.name}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="field-group">
        <label className="field-label" htmlFor="sub-x">Your X handle (optional)</label>
        <div className="field-input-wrap">
          <span className="field-prefix" aria-hidden="true">@</span>
          <input
            id="sub-x"
            className="field-input has-prefix"
            type="text"
            maxLength={60}
            autoComplete="off"
            value={xHandle}
            onChange={(e) => setXHandle(e.target.value.replace(/^@+/, ""))}
          />
        </div>
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="sub-linkedin">
          Your LinkedIn profile (optional)
        </label>
        <input
          id="sub-linkedin"
          className="field-input"
          type="url"
          inputMode="url"
          maxLength={200}
          placeholder="https://www.linkedin.com/in/you"
          value={linkedinUrl}
          onChange={(e) => setLinkedinUrl(e.target.value)}
        />
      </div>

      {/* Closed by default so solo builders see a short form. Open when a teammate is saved. */}
      <details className="submit-team" open={start.teammateName || start.teammateEmail || start.teammate || start.teammateLinkedinUrl ? true : undefined}>
        <summary className="submit-team-summary">Teammate (optional)</summary>
        <p className="submit-note">
          Teams are two people max: you and one teammate. Leave this empty if you built solo.
        </p>
        <div className="field-group">
          <label className="field-label" htmlFor="sub-team-name">Teammate name</label>
          <input
            id="sub-team-name"
            className="field-input"
            type="text"
            maxLength={80}
            value={teammateName}
            onChange={(e) => setTeammateName(e.target.value)}
          />
        </div>
        <div className="field-group">
          <label className="field-label" htmlFor="sub-team-email">Teammate email</label>
          <input
            id="sub-team-email"
            className="field-input"
            type="email"
            inputMode="email"
            maxLength={200}
            autoComplete="off"
            value={teammateEmail}
            onChange={(e) => setTeammateEmail(e.target.value)}
          />
          <p className="submit-note">Only the Build Break judges see this.</p>
        </div>
        <div className="field-group">
          <label className="field-label" htmlFor="sub-teammate">Teammate X handle</label>
          <div className="field-input-wrap">
            <span className="field-prefix" aria-hidden="true">@</span>
            <input
              id="sub-teammate"
              className="field-input has-prefix"
              type="text"
              maxLength={60}
              autoComplete="off"
              value={teammate}
              onChange={(e) => setTeammate(e.target.value.replace(/^@+/, ""))}
            />
          </div>
        </div>
        <div className="field-group">
          <label className="field-label" htmlFor="sub-team-linkedin">
            Teammate LinkedIn profile
          </label>
          <input
            id="sub-team-linkedin"
            className="field-input"
            type="url"
            inputMode="url"
            maxLength={200}
            placeholder="https://www.linkedin.com/in/them"
            value={teammateLinkedinUrl}
            onChange={(e) => setTeammateLinkedinUrl(e.target.value)}
          />
        </div>
      </details>

      {error ? (
        <p className="form-error" role="alert">{error}</p>
      ) : null}
      {saved ? (
        <p className="submit-saved" role="status">
          Saved. It shows in the gallery after review.
        </p>
      ) : null}

      <button type="submit" className="submit-button" disabled={saving}>
        {saving ? "Saving..." : existing ? "Save changes _" : "Submit app _"}
      </button>
      {existing ? (
        <button type="button" className="success-reset" onClick={() => void handleDelete()}>
          Remove this submission
        </button>
      ) : null}
    </form>
  );
}
