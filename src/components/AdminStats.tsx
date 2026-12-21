import { useEffect, useMemo, useRef, useState } from "react";
import { Radio } from "lucide-react";
import { useQuery } from "convex/react";
import { getStatsRef, type BreakdownItem, type StatsRange, type StatsResponse } from "../lib/convexApi";
import { countryLabel } from "../lib/geo";
import { cx, Loading, PageBar, plural, Section, Status } from "./AdminUi";
import { Resizer } from "./AdminResizer";
import { CobeGlobe } from "./CobeGlobe";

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

const number = (value: number) => value.toLocaleString("en-US");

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

/** The next round number at or above the tallest bar, so the axis reads 0, half, top. */
function axisTop(max: number): number {
  const power = 10 ** Math.floor(Math.log10(Math.max(max, 1)));
  // Below 10 the steps stay even, so the middle line is a whole number.
  const steps = power === 1 ? [2, 4, 6, 8, 10] : [1, 1.2, 1.6, 2, 3, 4, 5, 6, 8, 10];
  const step = steps.find((entry) => entry * power >= max) ?? 10;
  return Math.round(step * power);
}

/** Anonymous site traffic. The server only answers admins. */
export function AdminStats() {
  const [range, setRange] = useState<StatsRange>("7d");
  const [nowMs, setNowMs] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, []);

  // Rounded to the hour so the query stays subscribed instead of restarting every tick.
  const anchorHourMs = Math.floor(nowMs / 3_600_000) * 3_600_000;
  const fresh = useQuery(getStatsRef, { range, anchorHourMs });
  // Keep the last numbers on screen, dimmed, while a new range loads.
  const last = useRef<{ stats: StatsResponse; range: StatsRange } | null>(null);
  if (fresh) last.current = { stats: fresh, range };
  const shown = last.current;
  const bars = useMemo(
    () => (shown ? buildDisplayBars(shown.stats.timeline, shown.range, anchorHourMs) : []),
    [shown, anchorHourMs],
  );

  if (!shown) return <Loading />;
  const { stats } = shown;
  const figures = [
    ["Visitors", number(stats.visitors)],
    ["Page views", number(stats.pageviews)],
    ["Bounce rate", `${stats.bounceRate}%`],
    ["Average visit", formatDuration(stats.avgVisitSeconds)],
  ];

  return (
    <div className="adm-page">
      <PageBar>
        <label>
          <span className="adm-sr">Time range</span>
          <select className="adm-input" value={range} onChange={(event) => setRange(event.target.value as StatsRange)}>
            {RANGE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <Status tone={stats.liveCount > 0 ? "ok" : "neutral"} icon={Radio}>{number(stats.liveCount)} online now</Status>
      </PageBar>

      <div className={cx("adm-traffic", !fresh && "adm-stale")} aria-busy={!fresh}>
        <dl className="adm-figures">
          {figures.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        <div className="adm-traffic-main">
          <TrafficChart bars={bars} range={shown.range} />
          <div className="adm-breakdowns">
            <Breakdown title="Top pages" unit="views" items={stats.topPages} empty="No page views yet." />
            <Breakdown title="Referrers" unit="views" items={stats.referrers} empty="No referrers yet." />
            <Breakdown
              title="AI referrals"
              unit={`${stats.aiSharePercent}% of views`}
              items={stats.aiReferrals}
              empty="No AI referrals yet."
            />
            <Breakdown title="Countries" unit="views" items={stats.countries} empty="No countries yet." format={countryLabel} />
          </div>
        </div>
        <Resizer pane="traffic" label="Online now width" at="after" />
        <Section level="h2" title="Online now">
          <CobeGlobe nodes={stats.liveNodes} />
          {stats.liveNodes.length === 0 ? (
            <p className="adm-muted">Nobody is on the site right now.</p>
          ) : (
            <ul className="adm-live">
              {stats.liveNodes.slice(0, 8).map((node) => (
                <li key={node.id}>
                  <span>{node.city}, {node.country}</span>
                  <span className="adm-muted">{node.path}</span>
                  <span className="adm-num">{formatAgo(node.lastSeenAt, nowMs)}</span>
                </li>
              ))}
            </ul>
          )}
          {stats.liveCount > 8 ? <p className="adm-muted">And {number(stats.liveCount - 8)} more.</p> : null}
        </Section>
      </div>
      <p className="adm-note">Anonymous counts. No cookies, names or IP addresses are stored. Times are UTC.</p>
    </div>
  );
}

function TrafficChart({ bars, range }: { bars: StatsResponse["timeline"]; range: StatsRange }) {
  const [active, setActive] = useState<number | null>(null);
  const top = axisTop(Math.max(...bars.map((bar) => bar.pageviews), 0));
  return (
    <Section
      level="h2"
      title="Traffic"
      action={
        <div className="adm-legend">
          <span><i className="adm-chart-1" aria-hidden="true" />Page views</span>
          <span><i className="adm-chart-2" aria-hidden="true" />Visitors</span>
        </div>
      }
    >
      <div className="adm-chart" aria-hidden="true" onPointerLeave={() => setActive(null)}>
        <div className="adm-chart-axis">
          {[top, top / 2, 0].map((tick) => <span key={tick}>{number(tick)}</span>)}
        </div>
        <div className="adm-chart-plot">
          {bars.map((bar, index) => (
            <div
              key={bar.ts}
              className={cx("adm-chart-slot", active === index && "adm-chart-active")}
              onPointerEnter={() => setActive(index)}
              onPointerDown={() => setActive(index)}
            >
              <div className="adm-chart-bars">
                <i className="adm-chart-1" style={{ height: `${(bar.pageviews / top) * 100}%` }} />
                <i className="adm-chart-2" style={{ height: `${(bar.visitors / top) * 100}%` }} />
              </div>
              <span className="adm-chart-label">{formatBucketLabel(bar.ts, range)}</span>
              {active === index ? (
                <div className={cx("adm-tip", index >= bars.length / 2 && "adm-tip-left")}>
                  <strong>{formatBucketLabel(bar.ts, range)}</strong>
                  <span>{plural(bar.pageviews, "page view")}</span>
                  <span>{plural(bar.visitors, "visitor")}</span>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>
      <details className="adm-more">
        <summary>Show as a table</summary>
        <div className="adm-panel">
          <table className="adm-table adm-table-plain">
            <thead>
              <tr><th scope="col">From</th><th scope="col" className="adm-num">Page views</th><th scope="col" className="adm-num">Visitors</th></tr>
            </thead>
            <tbody>
              {bars.map((bar) => (
                <tr key={bar.ts}>
                  <td>{formatBucketLabel(bar.ts, range)}</td>
                  <td className="adm-num">{number(bar.pageviews)}</td>
                  <td className="adm-num">{number(bar.visitors)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Section>
  );
}

function Breakdown({ title, unit, items, empty, format }: {
  title: string;
  unit: string;
  items: Array<BreakdownItem>;
  empty: string;
  format?: (key: string) => string;
}) {
  const max = Math.max(...items.map((item) => item.count), 1);
  return (
    <Section level="h2" title={title} action={<span className="adm-muted">{unit}</span>}>
      {items.length === 0 ? <p className="adm-muted">{empty}</p> : (
        <ul className="adm-breakdown">
          {items.map((item) => (
            <li key={item.key}>
              <span>{format ? format(item.key) : item.key}</span>
              <span className="adm-num">{number(item.count)}</span>
              <i aria-hidden="true"><b style={{ width: `${(item.count / max) * 100}%` }} /></i>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
