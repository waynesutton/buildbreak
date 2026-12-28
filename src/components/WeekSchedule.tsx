import { useEffect, useRef, useState } from "react";
import { SCHEDULE_WEEKS } from "../data/schedule";
import { weekStates, type WeekState } from "../lib/weekState";
import { PrizePanel } from "./PrizePanel";
import { useQuery } from "convex/react";
import { prizes, type PrizeSheets } from "../lib/prizeApi";
import { WeekFigureCard } from "./WeekFigureCard";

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

// Scrolls the prize panel into view. Without force, it stays put when the panel is already on screen.
function scrollToPanel(id: string, force = false) {
  const panel = document.getElementById(id);
  if (!panel) return;
  const rect = panel.getBoundingClientRect();
  if (force || rect.top < 0 || rect.top > window.innerHeight * 0.6) {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    panel.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }
}

export function WeekSchedule({ connected, now }: { connected: boolean; now: number }) {
  return connected ? <ConnectedSchedule now={now} /> : <ScheduleView sheets={{}} now={now} />;
}

function ConnectedSchedule({ now }: { now: number }) {
  const sheets = useQuery(prizes.publishedWeeks);
  const draft = useLocalDraft();
  return <ScheduleView now={now} sheets={{ ...sheets, ...draft }} />;
}

// Local dev only: ?preview=week-2,week-3 shows the private sheet in prds/private/ as if it were published.
// Production builds drop this branch, so the private file never ships in the bundle.
function useLocalDraft(): PrizeSheets {
  const [draft, setDraft] = useState<PrizeSheets>({});
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const weeks = (new URLSearchParams(window.location.search).get("preview") ?? "")
      .split(",")
      .filter((week) => /^week-\d$/.test(week));
    for (const week of weeks) {
      void fetch(`/prds/private/${week}.json`)
        .then((response) => (response.ok ? response.json() : null))
        .then((sheet) => sheet && setDraft((current) => ({ ...current, [week]: sheet })));
    }
  }, []);
  return draft;
}

export function ScheduleView({ now, sheets }: { now: number; sheets: PrizeSheets }) {
  // Week 1's list ships in the bundle. Later weeks stay locked until their sheet is published.
  const states = weekStates(SCHEDULE_WEEKS, now).map((state, i) =>
    i > 0 && !sheets[SCHEDULE_WEEKS[i].id] ? "locked" : state,
  );
  // Remount on rollover so a manual toggle from last week cannot suppress the reveal.
  const active = states.lastIndexOf("live");
  return <Boxes key={active} states={states} active={active} sheets={sheets} />;
}

function Boxes({ states, active, sheets }: { states: WeekState[]; active: number; sheets: PrizeSheets }) {
  // With no live week (a reveal still pending), the closed panel points at the latest week with prizes.
  const latest = Math.max(0, states.reduce((last, state, i) => (state === "locked" ? last : i), 0));
  const [openableIndex, select] = useState(active >= 0 ? active : latest);
  const openableState = states[openableIndex];
  const [open, setOpen] = useState(active >= 0);
  const toggled = useRef(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const lidAngle = useLidAngle(open, 0);
  const panelId = "week-prizes";

  // On phones the cards stack, so the panel opens below Week 5 and off screen. Once it has
  // expanded, bring it into view if it isn't already.
  // Skip the first render so an already open panel doesn't scroll the page on load.
  useEffect(() => {
    if (!open || !toggled.current) return;
    const timer = window.setTimeout(() => scrollToPanel(panelId), 480);
    return () => window.clearTimeout(timer);
  }, [open, openableIndex]);

  // A link like /#week-2 opens that week's box. Sheets arrive after the first render, so
  // check again whenever a week unlocks. Locked weeks ignore the link.
  const stateKey = states.join();
  useEffect(() => {
    let timer = 0;
    const openFromHash = () => {
      const i = SCHEDULE_WEEKS.findIndex((week) => `#${week.id}` === window.location.hash);
      if (i < 0 || states[i] === "locked") return;
      select(i);
      setOpen(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => scrollToPanel(panelId, true), 480);
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => {
      window.removeEventListener("hashchange", openFromHash);
      window.clearTimeout(timer);
    };
  }, [stateKey]);

  return (
    <>
      <section className="schedule-band" aria-label="Five week prize schedule">
        {SCHEDULE_WEEKS.map((week, i) => {
          const state = states[i];
          const openable = state !== "locked";
          const expanded = i === openableIndex && open;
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
                  lidAngle={i === openableIndex ? lidAngle : 0}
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
              ref={i === openableIndex ? toggle : undefined}
              type="button"
              className="week-item week-item-open"
              data-state={state}
              aria-expanded={expanded}
              aria-controls={panelId}
              onClick={() => {
                toggled.current = true;
                select(i);
                setOpen(!expanded);
              }}
            >
              {content}
              <span className="week-open-cta">{expanded ? "Close the box" : "Open the box"}</span>
            </button>
          );
        })}
      </section>
      {openableIndex >= 0 && (
        <PrizePanel
          sheet={sheets[SCHEDULE_WEEKS[openableIndex].id] ?? null}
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
