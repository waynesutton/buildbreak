import { type ReactNode, useEffect, useState } from "react";
import { clockNow } from "../lib/clock";
import { deadlineLabels, timeLeft } from "../lib/deadline";

interface DeadlineTimerProps {
  weekLabel: string;
  closesAt: number;
  // An extra link or note after the deadline.
  children?: ReactNode;
}

/** Live hours, minutes and seconds until a week closes. The parent decides when to show it. */
export function DeadlineTimer({ weekLabel, closesAt, children }: DeadlineTimerProps) {
  const [now, setNow] = useState(clockNow);

  useEffect(() => {
    const left = closesAt - clockNow();
    if (left <= 0) return;
    // Wake on the next whole second left, so ticks never drift or skip.
    const timer = window.setTimeout(() => setNow(clockNow()), left % 1000 || 1000);
    return () => window.clearTimeout(timer);
  }, [now, closesAt]);

  const { hours, minutes, seconds } = timeLeft(closesAt, now);
  const { local, pacific } = deadlineLabels(closesAt);
  const title = `${weekLabel} submissions close in`;

  return (
    <div className="deadline">
      <p className="deadline-title">{title}</p>
      <div className="countdown-grid deadline-cells" role="timer" aria-live="off" aria-label={title}>
        {([[hours, "hrs"], [minutes, "min"], [seconds, "sec"]] as const).map(([value, unit]) => (
          <div className="countdown-cell" key={unit}>
            <span className="countdown-value">{String(value).padStart(2, "0")}</span>
            <span className="countdown-unit">{unit}</span>
          </div>
        ))}
      </div>
      <p className="deadline-note">
        {local ? (
          <>
            <span>Closes <strong>{local}</strong> your time</span>
            <span>{pacific}</span>
          </>
        ) : (
          <span>Closes <strong>{pacific}</strong></span>
        )}
        {children}
      </p>
    </div>
  );
}
