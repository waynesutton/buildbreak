import type { PrizeSheet } from "../../convex/prizeModel";
import { PrizeCards, WeekLink } from "./PrizeCards";
import { draw } from "../data/prizes/art";
import type { ComponentType } from "react";
import LaterWeekPrizes from "../data/prizes/later-weeks";
import WeekOnePrizes from "../data/prizes/week-1";
import { participantCredits } from "../data/prizes/every-week";
import type { WeekItem } from "../data/schedule";
import { weekUnlockMs, type WeekState } from "../lib/weekState";
import { InkBox, type Frame } from "./WeekFigureCard";

export interface PrizePreviewProps {
  week: WeekItem;
  onClose: () => void;
}

// Published prize lists by week. A week's list only shows once that week unlocks.
const PRIZE_LISTS: Partial<Record<string, ComponentType<PrizePreviewProps>>> = {
  "week-1": WeekOnePrizes,
  "week-3": LaterWeekPrizes,
  "week-4": LaterWeekPrizes,
  "week-5": LaterWeekPrizes,
};

const svgUrl = (svg: string) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);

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

interface PrizePanelProps extends PrizePreviewProps {
  id: string;
  state: WeekState;
  open: boolean;
  sheet: PrizeSheet | null;
}

export function PrizePanel({ sheet, id, week, state, open, onClose }: PrizePanelProps) {
  const Prizes = state === "locked" ? undefined : PRIZE_LISTS[week.id];
  return (
    <div className={`prize-panel-wrap ${open ? "open" : ""}`} inert={!open}>
      <div className="prize-panel-clip" id={id}>
        {state !== "locked" && sheet ? (
          <PrizeCards week={week} onClose={onClose} offers={sheet.offers} spotlight
            participantCredits={participantCredits}
            featured={sheet.hardware.map(({ back, ...item }) => ({
              ...item,
              draw: item.image === "watch" ? angle => draw(2, angle - 18)
                : item.image === "board" ? angle => draw(3, angle + 20) : undefined,
              artwork: svgUrl(item.image),
              backArtwork: back && svgUrl(back),
            }))}
          />
        ) : Prizes ? (
          <Prizes week={week} onClose={onClose} />
        ) : (
          <UpcomingPrizes id={id} week={week} state={state} />
        )}
      </div>
    </div>
  );
}

function UpcomingPrizes({ id, week, state }: Pick<PrizePanelProps, "id" | "week" | "state">) {
  const titleId = `${id}-title`;
  const unlockLabel = `${unlockFormat.format(weekUnlockMs(week))} PT`;

  return (
    <section className="prize-panel" aria-labelledby={titleId}>
      <div className="prize-panel-side">
        <h2 id={titleId} className="prize-panel-title">
          {week.label} prizes <WeekLink week={week} />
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
  );
}
