const CLOSING_WINDOW_MS = 24 * 60 * 60 * 1000;
const PACIFIC = "America/Los_Angeles";

/** The moment the countdown appears: 24 hours before a week closes. */
export function closingStartsAt(closesAt: number): number {
  return closesAt - CLOSING_WINDOW_MS;
}

export function isClosing(closesAt: number, nowMs: number): boolean {
  return nowMs >= closingStartsAt(closesAt) && nowMs < closesAt;
}

// Rounds up so the clock reads 00:00:00 only once the week has closed.
export function timeLeft(closesAt: number, nowMs: number) {
  const total = Math.max(0, Math.ceil((closesAt - nowMs) / 1000));
  return {
    hours: Math.floor(total / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

/** The time to print for a close. Midnight Pacific reads better as 11:59 PM the day before. */
export function deadlineLabelMs(closesAt: number): number {
  const clock = new Intl.DateTimeFormat("en-US", {
    timeZone: PACIFIC,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  }).format(closesAt);
  return clock === "00:00" ? closesAt - 60_000 : closesAt;
}

// Date and time are joined by hand because browsers disagree on "," or "at" between them.
function formatIn(ms: number, timeZone: string | undefined): string {
  const date = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", month: "short", day: "numeric" });
  const time = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" });
  return `${date.format(ms)} at ${time.format(ms)}`;
}

/**
 * The deadline in the visitor's own time zone and in Pacific time.
 * `local` is null when both clocks read the same, so nobody sees it twice.
 */
export function deadlineLabels(closesAt: number, timeZone?: string) {
  const at = deadlineLabelMs(closesAt);
  const pacific = formatIn(at, PACIFIC);
  const local = formatIn(at, timeZone);
  if (local === pacific) return { pacific: `${pacific} PT`, local: null };
  const zone = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" })
    .formatToParts(at)
    .find((part) => part.type === "timeZoneName")?.value;
  return { pacific: `${pacific} PT`, local: zone ? `${local} ${zone}` : local };
}
