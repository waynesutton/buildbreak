import { useEffect, useState } from "react";
import { LAUNCH_TIMESTAMP_MS } from "../data/schedule";

interface RemainingTime {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isLive: boolean;
}

function getRemaining(nowMs: number): RemainingTime {
  const diff = LAUNCH_TIMESTAMP_MS - nowMs;
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isLive: true };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return { days, hours, minutes, seconds, isLive: false };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function Countdown() {
  const [remaining, setRemaining] = useState<RemainingTime>(() => getRemaining(Date.now()));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setRemaining(getRemaining(Date.now()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section className="countdown-panel" aria-label="Event launch countdown">
      <div className="date-line">
        <span className="date-range">
          December 14 - January 15
          <span className="terminal-cursor" aria-hidden="true" />
        </span>
        <span className="launch-meta">Started Dec 14 · 9:00 AM PT</span>
      </div>

      {remaining.isLive ? (
        <div className="countdown-live" role="status">
          Week 1 is live. Ship your build by Sunday night.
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
