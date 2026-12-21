import { useEffect, useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { prizes } from "../lib/prizeApi";
import { releaseAt, closesAt, type PrizeSheet } from "../../convex/prizeModel";
import { ScheduleView } from "./WeekSchedule";

export function AdminPrizes() {
  const draft = useQuery(prizes.review);
  const stage = useMutation(prizes.stage);
  const queue = useMutation(prizes.queue);
  const [checked, setChecked] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [before, setBefore] = useState(false);
  const [, refreshTime] = useState(0);
  useEffect(() => {
    const timers = [releaseAt, closesAt]
      .filter((time) => time > Date.now())
      .map((time) =>
        window.setTimeout(
          () => {
            setChecked(undefined);
            refreshTime(time);
          },
          time - Date.now() + 50,
        ),
      );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
      setChecked(undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update prizes.");
    } finally {
      setBusy(false);
    }
  }
  if (draft === undefined) return <p>Loading prizes…</p>;
  const queued = draft?.status === "queued";
  const now = Date.now();
  return (
    <section className="prize-admin">
      <h2>Week 2 · {draft?.status ?? "No draft"}</h2>
      <p>Monday, Dec 21, 2026 at 9 AM PT · 17:00 UTC</p>
      <p>
        Homepage only. Week 1 closes and Week 2 opens. Email stays separate.
      </p>
      {(!draft || draft.status === "draft") && now < closesAt && (
        <label>
          Load private prize sheet
          <input
            disabled={busy}
            type="file"
            accept=".json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file)
                void run(async () =>
                  stage({
                    sheet: JSON.parse(await file.text()) as PrizeSheet,
                    revision: draft?.revision ?? 0,
                  }),
                );
            }}
          />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      {draft && (
        <>
          <div className="admin-actions">
            <button
              className="auth-button"
              aria-pressed={before}
              onClick={() => setBefore(true)}
            >
              8:59 AM PT
            </button>
            <button
              className="auth-button"
              aria-pressed={!before}
              onClick={() => setBefore(false)}
            >
              9 AM PT
            </button>
          </div>
          <ScheduleView
            key={String(before) + draft.revision}
            sheet={before ? null : draft.sheet}
            now={releaseAt - (before ? 60000 : 0)}
          />
          {draft.status === "draft" && now < closesAt && !before && (
            <label>
              <input
                type="checkbox"
                checked={checked === draft.revision}
                onChange={(e) =>
                  setChecked(e.target.checked ? draft.revision : undefined)
                }
              />{" "}
              I reviewed all 5 hardware prizes and 12 offers.
            </label>
          )}
          {draft.status !== "live" &&
            (queued || (!before && now < closesAt)) && (
              <button
                className="auth-button"
                disabled={busy || (!queued && checked !== draft.revision)}
                onClick={() =>
                  void run(() =>
                    queue({
                      revision: draft.revision,
                      cancel: queued,
                      immediate: now >= releaseAt,
                    }),
                  )
                }
              >
                {queued
                  ? "Cancel queue"
                  : now >= releaseAt
                    ? "Publish Week 2 now"
                    : "Queue Week 2 for 9 AM PT"}
              </button>
            )}
        </>
      )}
    </section>
  );
}
