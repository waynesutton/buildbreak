import { useEffect, useRef, useState } from "react";
import { SCHEDULE_WEEKS } from "../data/schedule";
import { msUntilNextBoundary, weekStates, type WeekState } from "../lib/weekState";
import { PrizePanel } from "./PrizePanel";
import { LID_ANGLE, WeekFigureCard } from "./WeekFigureCard";

// The schedule changes the artwork, never the expanded state.
const OPENABLE_WEEK_IDS = new Set(["week-1"]);

// Labels and accessible names never include a prize name, so locked weeks can't leak one.
const LABEL: Record<WeekState, string> = {
  locked: "New prize announced",
  live: "This week’s prize",
  past: "Prize announced",
};

const ART_LABEL: Record<WeekState, string> = {
  locked: "prize locked",
  live: "prize unlocked this week",
  past: "prize announced earlier",
};

// Dev-only ?now=<ISO> override for previewing states before launch, e.g. ?now=2026-12-29T12:00:00-08:00.
// Production builds ignore it so visitors always see the real schedule.
const PREVIEW_NOW = import.meta.env.DEV && typeof window !== "undefined" && new URLSearchParams(window.location.search).has("now");

function initialNow(): number {
  if (!PREVIEW_NOW) return Date.now();
  const param = new URLSearchParams(window.location.search).get("now");
  const parsed = param ? Date.parse(param) : NaN;
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

function useScheduleNow(): number {
  const [now, setNow] = useState(initialNow);
  const frozen = PREVIEW_NOW;

  useEffect(() => {
    if (frozen) return;
    // Wake at the next unlock or close, and re-check every minute in case the tab slept.
    const wait = msUntilNextBoundary(SCHEDULE_WEEKS, Date.now());
    const boundary = wait === null ? undefined : window.setTimeout(() => setNow(Date.now()), Math.min(wait + 500, 2_147_000_000));
    const tick = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      if (boundary !== undefined) window.clearTimeout(boundary);
      window.clearInterval(tick);
    };
  }, [now, frozen]);

  return now;
}

function LockIcon() {
  return (
    <svg className="week-lock" viewBox="0 0 11 13" aria-hidden="true" focusable="false">
      <path d="M2.6 5.6V3.9a2.9 2.9 0 0 1 5.8 0v1.7" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <rect x="0.7" y="5.6" width="9.6" height="6.7" rx="1.4" fill="currentColor" />
      <circle cx="5.5" cy="8.9" r="1" fill="var(--sky-surface)" />
    </svg>
  );
}

const OPEN_ANGLE = 1.3;
const LID_MS = 700;

// Animates a card's lid between its resting angle and fully open. Reduced motion jumps straight there.
function useLidAngle(open: boolean, rest: number): number {
  const [angle, setAngle] = useState(rest);
  const current = useRef(rest);

  useEffect(() => {
    const target = open ? OPEN_ANGLE : rest;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      current.current = target;
      setAngle(target);
      return;
    }
    const from = current.current;
    const start = performance.now();
    let frame = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / LID_MS);
      const value = from + (target - from) * (1 - Math.pow(1 - k, 3));
      current.current = value;
      setAngle(value);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [open, rest]);

  return angle;
}

export function WeekSchedule() {
  const now = useScheduleNow();
  const states = weekStates(SCHEDULE_WEEKS, now);
  const openableIndex = SCHEDULE_WEEKS.findIndex((w) => OPENABLE_WEEK_IDS.has(w.id));
  const openableState = openableIndex >= 0 ? states[openableIndex] : "locked";
  // Once the week is live its prizes start expanded. A locked week stays closed.
  const [open, setOpen] = useState(openableState !== "locked");
  const toggled = useRef(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const lidAngle = useLidAngle(open, LID_ANGLE[openableState]);
  const panelId = "week-prizes";

  // On phones the cards stack, so the panel opens below Week 5 and off screen. Once it has
  // expanded, bring it into view if it isn't already.
  // Skip the first render so an already open panel doesn't scroll the page on load.
  useEffect(() => {
    if (!open || !toggled.current) return;
    const timer = window.setTimeout(() => {
      const panel = document.getElementById(panelId);
      if (!panel) return;
      const rect = panel.getBoundingClientRect();
      if (rect.top < 0 || rect.top > window.innerHeight * 0.6) {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        panel.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      }
    }, 480);
    return () => window.clearTimeout(timer);
  }, [open]);

  return (
    <>
      <section className="schedule-band" aria-label="Five week prize schedule">
        {SCHEDULE_WEEKS.map((week, i) => {
          const state = states[i];
          const openable = i === openableIndex;
          const content = (
            <>
              <span className="week-stars" aria-hidden="true">
                {week.stars}
              </span>
              <span className="week-label">{week.label}</span>
              <span className="week-dates">{week.dates}</span>
              <div className="week-art">
                <WeekFigureCard
                  state={state}
                  label={`${week.label} ${ART_LABEL[state]}`}
                  lidAngle={openable ? lidAngle : undefined}
                />
              </div>
              <span className={`week-subtitle ${state === "live" ? "live" : ""}`}>
                {state === "locked" && <LockIcon />}
                <span>{LABEL[state]}</span>
              </span>
            </>
          );

          if (!openable) {
            return (
              <div key={week.id} className="week-item" data-state={state}>
                {content}
              </div>
            );
          }

          return (
            <button
              key={week.id}
              ref={toggle}
              type="button"
              className="week-item week-item-open"
              data-state={state}
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => {
                toggled.current = true;
                setOpen((v) => !v);
              }}
            >
              {content}
              <span className="week-open-cta">{open ? "Close the box" : "Open the box"}</span>
            </button>
          );
        })}
      </section>
      {openableIndex >= 0 && (
        <PrizePanel
          id={panelId}
          week={SCHEDULE_WEEKS[openableIndex]}
          state={openableState}
          open={open}
          onClose={() => {
            setOpen(false);
            toggle.current?.focus();
          }}
        />
      )}
    </>
  );
}
