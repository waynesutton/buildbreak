import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "convex/react";
import {
  getStatsRef,
  type BreakdownItem,
  type StatsRange,
  type StatsResponse,
} from "../lib/convexApi";
import { countryLabel } from "../lib/geo";
import { CobeGlobe, MiniLaptopIcon } from "./CobeGlobe";
import { Starfield } from "./Starfield";

const RANGE_OPTIONS: Array<{ value: StatsRange; label: string }> = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "24h", label: "Last 24 hours" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "6m", label: "Last 6 months" },
  { value: "12m", label: "Last 12 months" },
  { value: "all", label: "All time" },
];

const EMPTY_STATS: StatsResponse = {
  liveCount: 0,
  visitors: 0,
  pageviews: 0,
  bounceRate: 0,
  avgVisitSeconds: 0,
  aiSharePercent: 0,
  timeline: [],
  topPages: [],
  referrers: [],
  aiReferrals: [],
  countries: [],
  liveNodes: [],
};

function formatDuration(seconds: number): string {
  if (seconds <= 0) return "0s";
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs}s`;
}

function formatAgo(lastSeenAt: number, nowMs: number): string {
  const diffSec = Math.max(1, Math.round((nowMs - lastSeenAt) / 1000));
  if (diffSec < 60) return `${diffSec}s`;
  return `${Math.floor(diffSec / 60)}m`;
}

function formatBucketLabel(ts: number, range: StatsRange): string {
  const d = new Date(ts);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  if (range === "today" || range === "yesterday" || range === "24h") {
    return `${hh}:00`;
  }
  const month = d.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  if (range === "7d") {
    return `${month} ${d.getUTCDate()} ${hh}h`;
  }
  return `${month} ${d.getUTCDate()}`;
}

function buildDisplayBars(
  timeline: StatsResponse["timeline"],
  range: StatsRange,
  anchorHourMs: number,
): StatsResponse["timeline"] {
  if (timeline.length >= 14) {
    return timeline;
  }
  const HOUR_MS = 3_600_000;
  const DAY_MS = 86_400_000;
  const useHourly = range === "today" || range === "yesterday" || range === "24h" || range === "7d";
  const stepMs = useHourly ? HOUR_MS : DAY_MS;
  const slots = 14;
  const endSlot =
    range === "yesterday"
      ? Math.floor(anchorHourMs / DAY_MS) * DAY_MS - stepMs
      : useHourly
        ? anchorHourMs
        : Math.floor(anchorHourMs / DAY_MS) * DAY_MS;

  const bySlot = new Map<number, { pageviews: number; visitors: number }>();
  for (const item of timeline) {
    const slotTs = Math.floor(item.ts / stepMs) * stepMs;
    const prev = bySlot.get(slotTs) ?? { pageviews: 0, visitors: 0 };
    bySlot.set(slotTs, {
      pageviews: prev.pageviews + item.pageviews,
      visitors: prev.visitors + item.visitors,
    });
  }

  const bars: StatsResponse["timeline"] = [];
  for (let i = slots - 1; i >= 0; i--) {
    const ts = endSlot - i * stepMs;
    const found = bySlot.get(ts);
    bars.push({
      ts,
      pageviews: found?.pageviews ?? 0,
      visitors: found?.visitors ?? 0,
    });
  }
  return bars;
}

function BreakdownColumn({
  title,
  subtitle,
  items,
  emptyLabel,
  formatKey,
}: {
  title: string;
  subtitle: string;
  items: Array<BreakdownItem>;
  emptyLabel: string;
  formatKey?: (k: string) => string;
}) {
  const maxCount = items.length > 0 ? Math.max(...items.map((i) => i.count), 1) : 1;

  return (
    <article className="stats-mini-card">
      <div className="stats-mini-head">
        <span>{title}</span>
        <span>{subtitle}</span>
      </div>
      {items.length === 0 ? (
        <div className="stats-empty-row">{emptyLabel}</div>
      ) : (
        <div className="stats-mini-list">
          {items.map((item) => {
            const widthPct = Math.max(6, Math.round((item.count / maxCount) * 100));
            return (
              <div key={item.key} className="stats-mini-row">
                <div className="stats-mini-row-top">
                  <span className="stats-mini-key">
                    {formatKey ? formatKey(item.key) : item.key}
                  </span>
                  <strong>{item.count.toLocaleString("en-US")}</strong>
                </div>
                <div className="stats-mini-track">
                  <div className="stats-mini-fill" style={{ width: `${widthPct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}

function StatsPageLive({
  range,
  anchorHourMs,
  onData,
}: {
  range: StatsRange;
  anchorHourMs: number;
  onData: (data: StatsResponse | undefined) => void;
}) {
  const data = useQuery(getStatsRef, { range, anchorHourMs });
  useEffect(() => {
    onData(data);
  }, [data, onData]);
  return null;
}

export function StatsPage({ convexConnected }: { convexConnected: boolean }) {
  const [range, setRange] = useState<StatsRange>("7d");
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [liveData, setLiveData] = useState<StatsResponse | undefined>(undefined);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [hoveredBar, setHoveredBar] = useState<number | null>(null);
  const controlsRef = useRef<HTMLDivElement | null>(null);

  // Round to UTC hour so the Convex query stays subscribed without wall-clock thrashing.
  const anchorHourMs = useMemo(() => Math.floor(nowMs / 3_600_000) * 3_600_000, [nowMs]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 5_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (controlsRef.current && !controlsRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMenuOpen(false);
      }
      if (
        e.key.toLowerCase() === "s" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
      ) {
        void handleShare();
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  async function handleShare() {
    const url = typeof window !== "undefined" ? window.location.href : "https://buildbreak.sh/stats";
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard may be unavailable in insecure contexts.
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  const stats = liveData ?? EMPTY_STATS;
  const isLoading = convexConnected && liveData === undefined;
  const rangeLabel = RANGE_OPTIONS.find((o) => o.value === range)?.label ?? "Last 7 days";
  const displayBars = useMemo(
    () => buildDisplayBars(stats.timeline, range, anchorHourMs),
    [stats.timeline, range, anchorHourMs],
  );
  const maxBarViews = Math.max(...displayBars.map((b) => b.pageviews), 1);

  return (
    <div className="page-shell stats-shell">
      <title>Stats | Build Break</title>
      <Starfield />

      {convexConnected ? (
        <StatsPageLive range={range} anchorHourMs={anchorHourMs} onData={setLiveData} />
      ) : null}

      <main className="page-container stats-container">
        {/* Compact CLI command bar */}
        <header className="stats-cmd-bar">
          <div className="stats-cmd-left">
            <a href="/" className="stats-back-link">
              &larr; buildbreak.sh
            </a>
            <h1 className="stats-cmd-prompt">
              $ buildbreak <span>/stats --live</span>
              <span className="stats-cmd-cursor" aria-hidden="true" />
            </h1>
            <div className="stats-live-chip" aria-live="polite">
              <span className="stats-live-square" aria-hidden="true" />
              <span>{stats.liveCount} ONLINE</span>
            </div>
          </div>

          <div className="stats-cmd-right" ref={controlsRef}>
            <button type="button" className="stats-btn stats-btn-primary" onClick={() => void handleShare()}>
              <span>{copied ? "Copied URL" : "Share"}</span>
              <span className="stats-kbd">S</span>
            </button>

            <button
              type="button"
              className="stats-btn stats-btn-ghost"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={() => setMenuOpen((o) => !o)}
            >
              <span>{rangeLabel}</span>
              <span aria-hidden="true">&#9662;</span>
            </button>

            {menuOpen ? (
              <div className="stats-filter-menu" role="menu" aria-label="Date range filter">
                {RANGE_OPTIONS.map((opt) => {
                  const active = opt.value === range;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      className={`stats-filter-item${active ? " active" : ""}`}
                      onClick={() => {
                        setRange(opt.value);
                        setMenuOpen(false);
                      }}
                    >
                      <span>{opt.label}</span>
                      <span>{active ? "\u2713" : ""}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </header>

        {/* Split Command Deck Hero */}
        <section className="stats-deck-grid" aria-label="Live visitor globe and metrics">
          <CobeGlobe nodes={stats.liveNodes} />

          <aside className="stats-rail">
            <div className="stats-kpi-2x2">
              <article className="stats-kpi-tile gold">
                <span className="stats-kpi-label">Visitors</span>
                <span className="stats-kpi-val">
                  {isLoading ? "..." : stats.visitors.toLocaleString("en-US")}
                </span>
              </article>
              <article className="stats-kpi-tile green">
                <span className="stats-kpi-label">Pageviews</span>
                <span className="stats-kpi-val">
                  {isLoading ? "..." : stats.pageviews.toLocaleString("en-US")}
                </span>
              </article>
              <article className="stats-kpi-tile">
                <span className="stats-kpi-label">Bounce rate</span>
                <span className="stats-kpi-val">
                  {isLoading ? "..." : `${stats.bounceRate}%`}
                </span>
              </article>
              <article className="stats-kpi-tile">
                <span className="stats-kpi-label">Avg. visit</span>
                <span className="stats-kpi-val">
                  {isLoading ? "..." : formatDuration(stats.avgVisitSeconds)}
                </span>
              </article>
            </div>

            <div className="stats-live-feed-card">
              <div className="stats-panel-head">
                <strong>ACTIVE COMPUTERS</strong>
                <span className="stats-stream-tag">
                  {convexConnected ? "STREAMING" : "OFFLINE"}
                </span>
              </div>
              <div className="stats-live-rows">
                {stats.liveNodes.length === 0 ? (
                  <div className="stats-empty-row">
                    {convexConnected
                      ? "Waiting for active browser sessions..."
                      : "Connect Convex to stream live sessions."}
                  </div>
                ) : (
                  stats.liveNodes.slice(0, 6).map((node) => (
                    <div key={node.id} className="stats-live-row">
                      <span className="stats-live-row-left">
                        <MiniLaptopIcon size={13} />
                        <span>{node.city}</span>
                        <span className="stats-live-row-path">{node.path}</span>
                      </span>
                      <span className="stats-live-row-ago">
                        {formatAgo(node.lastSeenAt, nowMs)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </aside>
        </section>

        {/* Stepped Bar Traffic Timeline */}
        <section className="stats-timeline-card" aria-label="Traffic over time">
          <div className="stats-timeline-head">
            <strong>
              TRAFFIC PULSE · <span className="stats-range-accent">{rangeLabel.toUpperCase()}</span>
            </strong>
            <span>
              {hoveredBar !== null && displayBars[hoveredBar]
                ? `${formatBucketLabel(displayBars[hoveredBar].ts, range)}: ${displayBars[hoveredBar].pageviews.toLocaleString("en-US")} views · ${displayBars[hoveredBar].visitors.toLocaleString("en-US")} visitors`
                : "green bar = pageviews · gold cap = unique visitors"}
            </span>
          </div>

          <div className="stats-bar-chart">
            {displayBars.map((bucket, idx) => {
              const hasTraffic = bucket.pageviews > 0;
              const heightPct = hasTraffic
                ? Math.max(10, Math.round((bucket.pageviews / maxBarViews) * 100))
                : 3;
              return (
                <div
                  key={bucket.ts}
                  className={`stats-bar-col${hoveredBar === idx ? " active" : ""}${hasTraffic ? "" : " quiet"}`}
                  onMouseEnter={() => setHoveredBar(idx)}
                  onMouseLeave={() => setHoveredBar(null)}
                >
                  <div className="stats-bar-stack">
                    {bucket.visitors > 0 ? <div className="stats-bar-uv" /> : null}
                    <div className="stats-bar-pv" style={{ height: `${heightPct}%` }} />
                  </div>
                  <span className="stats-bar-lbl">{formatBucketLabel(bucket.ts, range)}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Four Breakdown Columns (No Revenue, No Devices) */}
        <section className="stats-strip-4" aria-label="Traffic breakdowns">
          <BreakdownColumn
            title="Top pages"
            subtitle="views"
            items={stats.topPages}
            emptyLabel="No page views yet."
          />
          <BreakdownColumn
            title="Referrers"
            subtitle="visits"
            items={stats.referrers}
            emptyLabel="No referrers yet."
          />
          <BreakdownColumn
            title="AI referrals"
            subtitle={`${stats.aiSharePercent}% share`}
            items={stats.aiReferrals}
            emptyLabel="No AI referrals yet."
          />
          <BreakdownColumn
            title="Countries"
            subtitle="coarse geo"
            items={stats.countries}
            emptyLabel="No regions yet."
            formatKey={countryLabel}
          />
        </section>

        <footer className="site-footer stats-footer" aria-label="Site links and privacy notice">
          <span className="stats-privacy-note">
            Public Convex telemetry · no cookies · no personal data · no login required
          </span>
          <a href="/" className="footer-link">
            Home
          </a>
          <a href="/llms.txt" className="footer-link">
            llms.txt
          </a>
          <a href="/index.md" className="footer-link">
            View Markdown
          </a>
        </footer>
      </main>
    </div>
  );
}
