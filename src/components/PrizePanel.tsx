import type { WeekItem } from "../data/schedule";
import { weekUnlockMs, type WeekState } from "../lib/weekState";
import { InkBox, type Frame } from "./WeekFigureCard";

// Inline blueprint panel that slides open between the week strip and Partners when a
// week's box is opened. Prize listings aren't published yet, so it says "Prizes coming
// soon" and never names a prize.

const PANEL_FRAME: Frame = { w: 220, h: 150, origin: [112, 96, 1.3] };

const unlockFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const STATUS: Record<WeekState, string> = { locked: "locked", live: "running", past: "done" };

interface PrizePanelProps {
  id: string;
  week: WeekItem;
  state: WeekState;
  open: boolean;
}

export function PrizePanel({ id, week, state, open }: PrizePanelProps) {
  const titleId = `${id}-title`;
  const unlockLabel = `${unlockFormat.format(weekUnlockMs(week))} PT`;

  return (
    // The grid-rows wrapper animates height; inert keeps the closed panel out of tab order.
    <div className={`prize-panel-wrap ${open ? "open" : ""}`} inert={!open}>
      <div className="prize-panel-clip">
        <section id={id} className="prize-panel" aria-labelledby={titleId}>
          <div className="prize-panel-side">
            <h2 id={titleId} className="prize-panel-title">
              {week.label} prizes
            </h2>
            <p className="prize-panel-meta">
              <b>{STATUS[state]}</b> · {week.dates}
            </p>
            <div className="prize-panel-art">
              <InkBox
                state="past"
                label={`${week.label} box opened`}
                frame={PANEL_FRAME}
                showStatus={false}
                showBalloon={false}
                tone="blueprint"
                className="prize-panel-svg"
              />
            </div>
            <p className="prize-panel-rule">Ship one app this week with a live URL, a public GitHub repo and a build log.</p>
          </div>
          <div className="prize-panel-soon" role="status">
            <span className="prize-panel-balloon" aria-hidden="true">
              ?
            </span>
            <p className="prize-panel-soon-title">Prizes coming soon</p>
            <p className="prize-panel-soon-body">
              {state === "locked" ? `${week.label} unlocks ${unlockLabel}.` : "Check back here for this week’s prize list."}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
