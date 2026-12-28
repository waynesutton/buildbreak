import { useEffect, useRef, useState } from "react";
import { CalendarClock, CircleCheck, CircleDashed, Upload } from "lucide-react";
import { useMutation, useQuery } from "convex/react";
import { PRIZE_WEEKS, type PrizeSheet, type PrizeWeek } from "../../convex/prizeModel";
import { prizes } from "../lib/prizeApi";
import { Button, Checkbox, Empty, ErrorText, Loading, PageBar, Segmented, Status, useRun } from "./AdminUi";
import { ScheduleView } from "./WeekSchedule";

const STATUS = {
  draft: { label: "Draft", tone: "neutral", icon: CircleDashed },
  queued: { label: "Queued for 9 AM PT", tone: "warn", icon: CalendarClock },
  live: { label: "Live on the homepage", tone: "ok", icon: CircleCheck },
} as const;

const WEEKS = Object.keys(PRIZE_WEEKS) as PrizeWeek[];

const releaseFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  weekday: "long",
  month: "short",
  day: "numeric",
});

export function AdminPrizes() {
  // Open on the next week still taking a release, else the last one.
  const [week, setWeek] = useState<PrizeWeek>(
    () => WEEKS.find((id) => PRIZE_WEEKS[id].closesAt > Date.now()) ?? WEEKS[WEEKS.length - 1],
  );
  return <WeekPrizes key={week} week={week} onWeek={setWeek} />;
}

function WeekPrizes({ week, onWeek }: { week: PrizeWeek; onWeek: (week: PrizeWeek) => void }) {
  const { label, releaseAt, closesAt, hardware, offers } = PRIZE_WEEKS[week];
  const draft = useQuery(prizes.review, { week });
  const live = useQuery(prizes.publishedWeeks);
  const stage = useMutation(prizes.stage);
  const queue = useMutation(prizes.queue);
  const [checked, setChecked] = useState<number>();
  const [before, setBefore] = useState(false);
  const [, refreshTime] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  const { run, error, busy } = useRun();

  // The release buttons change at 9 AM PT and at close, even on an open page.
  useEffect(() => {
    const timers = [releaseAt, closesAt]
      .filter((time) => time > Date.now())
      .map((time) =>
        window.setTimeout(() => {
          setChecked(undefined);
          refreshTime(time);
        }, time - Date.now() + 50),
      );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [releaseAt, closesAt]);

  if (draft === undefined) return <Loading />;

  const now = Date.now();
  const ended = now >= closesAt;
  const queued = draft?.status === "queued";
  const status = draft ? STATUS[draft.status] : null;
  const canLoad = (!draft || draft.status === "draft") && !ended;
  const fallback = "Couldn't update the prizes. Check the sheet and try again.";

  return (
    <div className="adm-page">
      <PageBar
        actions={canLoad ? (
          <>
            <input
              ref={file}
              hidden
              type="file"
              accept=".json"
              aria-label="Private prize sheet"
              onChange={(event) => {
                const picked = event.target.files?.[0];
                event.target.value = "";
                if (!picked) return;
                void run(
                  async () => {
                    await stage({
                      week,
                      sheet: JSON.parse(await picked.text()) as PrizeSheet,
                      revision: draft?.revision ?? 0,
                    });
                    setChecked(undefined);
                  },
                  { done: "Prize sheet loaded. Review it below.", fallback },
                );
              }}
            />
            <Button icon={Upload} disabled={busy} onClick={() => file.current?.click()}>Load prize sheet</Button>
          </>
        ) : null}
      >
        <Segmented
          label="Prize week"
          value={week}
          options={WEEKS.map((id) => ({ value: id, label: PRIZE_WEEKS[id].label }))}
          onChange={onWeek}
        />
        {status ? <Status tone={status.tone} icon={status.icon}>{status.label}</Status> : <span className="adm-muted">No draft</span>}
        <span className="adm-muted">{releaseFormat.format(releaseAt)} at 9 AM PT. Changes the homepage only, never email.</span>
      </PageBar>
      <ErrorText>{error}</ErrorText>

      {draft ? (
        <>
          <div className="adm-toolbar">
            <Segmented
              label="Preview time"
              value={before ? "before" : "after"}
              options={[{ value: "before", label: "8:59 AM PT" }, { value: "after", label: "9 AM PT" }]}
              onChange={(value) => setBefore(value === "before")}
            />
            <span className="adm-muted">Homepage preview</span>
          </div>
          <div className="adm-sitepreview">
            <ScheduleView
              key={String(before) + draft.revision}
              sheets={before ? { ...live, [week]: undefined } : { ...live, [week]: draft.sheet }}
              now={releaseAt - (before ? 60000 : 0)}
            />
          </div>
          {draft.status !== "live" && (queued || (!before && !ended)) ? (
            <div className="adm-row">
              {queued ? null : (
                <Checkbox
                  checked={checked === draft.revision}
                  onChange={(on) => setChecked(on ? draft.revision : undefined)}
                >
                  I reviewed all {hardware} hardware prizes and {offers} offers
                </Checkbox>
              )}
              <Button
                variant={queued ? "default" : "primary"}
                disabled={busy || (!queued && checked !== draft.revision)}
                onClick={() =>
                  void run(
                    async () => {
                      await queue({ week, revision: draft.revision, cancel: queued, immediate: now >= releaseAt });
                      setChecked(undefined);
                    },
                    { done: queued ? "Queue cancelled" : now >= releaseAt ? `${label} is live` : `${label} is queued`, fallback },
                  )
                }
              >
                {queued ? "Cancel queue" : now >= releaseAt ? `Publish ${label} now` : `Queue ${label} for 9 AM PT`}
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <Empty title="No prize sheet loaded">
          {canLoad ? <p>Load the private JSON sheet to preview it here before it goes public.</p> : null}
        </Empty>
      )}
    </div>
  );
}
