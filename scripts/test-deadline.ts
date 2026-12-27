// Run with: bun scripts/test-deadline.ts
import assert from "node:assert/strict";
import { WEEK_WINDOWS } from "../convex/submissions";
import { SCHEDULE_WEEKS } from "../src/data/schedule";
import { closingStartsAt, deadlineLabels, timeLeft } from "../src/lib/deadline";
import { closingWeek, homeWeekStatus, msUntilNextBoundary } from "../src/lib/weekState";

// The homepage clock reads the schedule, the form reads the server. They must agree.
for (const { weekId, closesAt } of WEEK_WINDOWS) {
  const weekLabel = SCHEDULE_WEEKS.find((week) => week.id === weekId)?.label;
  const start = closingStartsAt(closesAt);
  assert.equal(closingWeek(start - 1), null, `${weekId} shows no clock before its last day`);
  assert.equal(msUntilNextBoundary(SCHEDULE_WEEKS, start - 1), 1, `${weekId} wakes to show the clock`);
  assert.deepEqual(closingWeek(start), { weekLabel, closesAt });
  assert.deepEqual(closingWeek(closesAt - 1), { weekLabel, closesAt });
  assert.equal(msUntilNextBoundary(SCHEDULE_WEEKS, closesAt - 1), 1, `${weekId} wakes to hide the clock`);
  assert.equal(closingWeek(closesAt), null, `${weekId} hides the clock once closed`);
  assert.ok(!homeWeekStatus(closesAt).headline?.includes(`${weekLabel} is live`));
}

const [, week2, , , week5] = WEEK_WINDOWS;
const close = week2.closesAt;
assert.deepEqual(timeLeft(close, closingStartsAt(close)), { hours: 24, minutes: 0, seconds: 0 });
assert.deepEqual(timeLeft(close, close - 3_661_000), { hours: 1, minutes: 1, seconds: 1 });
assert.deepEqual(timeLeft(close, close - 1), { hours: 0, minutes: 0, seconds: 1 });
assert.deepEqual(timeLeft(close, close + 5000), { hours: 0, minutes: 0, seconds: 0 });

const pacific = "Sun, Dec 27 at 11:59 PM PT";
const normal = (value: string | null) => value?.replace(/\u202f/g, " ") ?? null;
const labels = (at: number, zone: string) => {
  const { local, pacific } = deadlineLabels(at, zone);
  return { local: normal(local), pacific: normal(pacific) };
};
assert.deepEqual(labels(close, "America/Los_Angeles"), { pacific, local: null });
assert.deepEqual(labels(close, "America/New_York"), { pacific, local: "Mon, Dec 28 at 2:59 AM EST" });
assert.deepEqual(labels(close, "Asia/Kolkata"), { pacific, local: "Mon, Dec 28 at 1:29 PM GMT+5:30" });
assert.equal(labels(week5.closesAt, "America/Los_Angeles").pacific, "Fri, Jan 15 at 5:00 PM PT");

console.log("Deadline checks passed.");
