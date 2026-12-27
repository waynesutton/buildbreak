import { SCHEDULE_WEEKS, type WeekItem } from "../data/schedule";
import { closingStartsAt, isClosing } from "./deadline";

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

// Submissions close before the next prize unlocks. The final Friday ends at 5 PM PT.
function entryCloseMs(week: WeekItem, final: boolean): number {
  return pacificTimeMs(week.endDate, final ? 17 : 24);
}

/** A week in its last 24 hours, when the homepage swaps its headline for a countdown. */
export interface ClosingWeek {
  weekLabel: string;
  closesAt: number;
}

export function closingWeek(nowMs: number): ClosingWeek | null {
  for (const [index, week] of SCHEDULE_WEEKS.entries()) {
    const closesAt = entryCloseMs(week, index === SCHEDULE_WEEKS.length - 1);
    if (isClosing(closesAt, nowMs)) return { weekLabel: week.label, closesAt };
  }
  return null;
}

export function homeWeekStatus(nowMs: number): { headline: string | null; entryHeading: string } {
  for (const [index, week] of SCHEDULE_WEEKS.entries()) {
    const final = index === SCHEDULE_WEEKS.length - 1;
    if (nowMs >= entryCloseMs(week, final)) continue;
    const deadline = final ? "Friday at 5 PM PT" : "Sunday night";
    const entryHeading = `Submit by ${deadline}`;
    if (nowMs < weekUnlockMs(week)) {
      return { headline: index === 0 ? null : `${week.label} opens Monday at 9 AM PT.`, entryHeading };
    }
    return { headline: `${week.label} is live. Ship your build by ${deadline}.`, entryHeading };
  }
  return { headline: "Build Break submissions are closed.", entryHeading: "Submissions are closed" };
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

// Milliseconds until the next unlock, countdown or close boundary, so the page flips state on time.
export function msUntilNextBoundary(weeks: Array<WeekItem>, nowMs: number): number | null {
  const boundaries = weeks.flatMap((week, i) => {
    const closesAt = entryCloseMs(week, i === weeks.length - 1);
    return [weekUnlockMs(week), closingStartsAt(closesAt), closesAt];
  });
  const last = weeks[weeks.length - 1];
  if (last) boundaries.push(pacificTimeMs(last.endDate, 24));
  const upcoming = boundaries.filter((b) => b > nowMs).sort((a, b) => a - b)[0];
  return upcoming === undefined ? null : upcoming - nowMs;
}
