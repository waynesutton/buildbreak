import { useEffect, useState } from "react";
import { LAUNCH_TIMESTAMP_MS, SCHEDULE_WEEKS } from "../data/schedule";
import { msUntilNextBoundary } from "./weekState";

// Only local previews can freeze the homepage clock with ?now=<ISO>.
const preview = import.meta.env.DEV && typeof window !== "undefined"
  ? Date.parse(new URLSearchParams(window.location.search).get("now") ?? "")
  : NaN;

export function useScheduleNow(): number {
  const [now, setNow] = useState(() => Number.isFinite(preview) ? preview : Date.now());

  useEffect(() => {
    if (Number.isFinite(preview)) return;
    const refresh = () => setNow(Date.now());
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
