import type { WeekItem } from "../data/schedule";

export type WeekState = "locked" | "live" | "past";

// Prizes unlock Mondays at 9:00 AM Pacific. The time zone is resolved through Intl so the
// offset stays right across daylight saving changes instead of assuming -08:00.
const UNLOCK_HOUR_PT = 9;
const PACIFIC = "America/Los_Angeles";

function pacificOffsetMinutes(utcMs: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: PACIFIC,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((asUtc - utcMs) / 60000);
}

// Converts a YYYY-MM-DD date plus a Pacific wall-clock hour into epoch milliseconds.
export function pacificTimeMs(isoDate: string, hour: number): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  const naive = Date.UTC(y, m - 1, d, hour);
  const offset = pacificOffsetMinutes(naive);
  return naive - offset * 60000;
}

export function weekUnlockMs(week: WeekItem): number {
  return pacificTimeMs(week.startDate, UNLOCK_HOUR_PT);
}

// A week is live from its unlock until the next week unlocks. The last week has no
// successor, so it stays live through the end of its endDate in Pacific time.
export function weekStates(weeks: Array<WeekItem>, nowMs: number): Array<WeekState> {
  return weeks.map((week, i) => {
    const unlock = weekUnlockMs(week);
    if (nowMs < unlock) return "locked";
    const next = weeks[i + 1];
    const end = next ? weekUnlockMs(next) : pacificTimeMs(week.endDate, 24);
    return nowMs < end ? "live" : "past";
  });
}

// Milliseconds until the next unlock or close boundary, so the strip flips state on time.
export function msUntilNextBoundary(weeks: Array<WeekItem>, nowMs: number): number | null {
  const boundaries = weeks.map(weekUnlockMs);
  const last = weeks[weeks.length - 1];
  if (last) boundaries.push(pacificTimeMs(last.endDate, 24));
  const upcoming = boundaries.filter((b) => b > nowMs).sort((a, b) => a - b)[0];
  return upcoming === undefined ? null : upcoming - nowMs;
}
