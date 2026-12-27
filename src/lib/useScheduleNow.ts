import { useEffect, useState } from "react";
import { LAUNCH_TIMESTAMP_MS, SCHEDULE_WEEKS } from "../data/schedule";
import { clockNow } from "./clock";
import { msUntilNextBoundary } from "./weekState";

export function useScheduleNow(): number {
  const [now, setNow] = useState(clockNow);

  useEffect(() => {
    const refresh = () => setNow(clockNow());
    const boundary = msUntilNextBoundary(SCHEDULE_WEEKS, now);
    // Tick the launch countdown, then wake at each entry or prize boundary.
    const interval = now < LAUNCH_TIMESTAMP_MS ? 1000 : 60_000;
    const timer = window.setTimeout(refresh, Math.min(interval, boundary ?? interval));
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [now]);

  return now;
}
