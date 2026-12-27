import { DATE_RANGE_LABEL, LAUNCH_LABEL, LAUNCH_TIMESTAMP_MS } from "../data/schedule";
import type { ClosingWeek } from "../lib/weekState";
import { DeadlineTimer } from "./DeadlineTimer";

interface RemainingTime {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function getRemaining(nowMs: number): RemainingTime {
  const diff = LAUNCH_TIMESTAMP_MS - nowMs;

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return { days, hours, minutes, seconds };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

interface CountdownProps {
  now: number;
  headline: string | null;
  closing: ClosingWeek | null;
}

export function Countdown({ now, headline, closing }: CountdownProps) {
  const remaining = headline === null ? getRemaining(now) : null;

  return (
    <section className="countdown-panel" aria-label={remaining ? "Event launch countdown" : "Event status"}>
      <div className="date-line">
        <span className="date-range">
          {DATE_RANGE_LABEL}
          <span className="terminal-cursor" aria-hidden="true" />
        </span>
        <span className="launch-meta">{remaining ? LAUNCH_LABEL : "Started Dec 14 · 9:00 AM PT"}</span>
      </div>

      {closing ? (
        <DeadlineTimer {...closing} />
      ) : !remaining ? (
        <div className="countdown-live" role="status">
          {headline}
        </div>
      ) : (
        <div className="countdown-grid" role="timer" aria-live="off">
          <div className="countdown-cell">
            <span className="countdown-value">{pad2(remaining.days)}</span>
            <span className="countdown-unit">days</span>
          </div>
          <div className="countdown-cell">
            <span className="countdown-value">{pad2(remaining.hours)}</span>
            <span className="countdown-unit">hrs</span>
          </div>
          <div className="countdown-cell">
            <span className="countdown-value">{pad2(remaining.minutes)}</span>
            <span className="countdown-unit">min</span>
          </div>
          <div className="countdown-cell">
            <span className="countdown-value">{pad2(remaining.seconds)}</span>
            <span className="countdown-unit">sec</span>
          </div>
        </div>
      )}
    </section>
  );
}
