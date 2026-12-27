// Run with Bun: bun scripts/test-gallery-markdown.ts
// Calls the real /api/gallery routes with the gallery queries stubbed, so no deployment is needed.
import assert from "node:assert/strict";
import { getFunctionName } from "convex/server";
import http from "../convex/http";

const card = (over: object) => ({
  id: "s1",
  title: "Ship *Log*",
  summary: "Tracks <b>builds</b> and [links].",
  demoUrl: "https://example.com/app_(beta)",
  repoUrl: "https://github.com/example/ship-log",
  xHandle: "builder",
  teammateName: "Pat",
  teammate: "pat_x",
  stack: ["convex", "not-a-partner"],
  screenshotUrl: null,
  videoUrl: "https://youtu.be/abc",
  builderName: "Sam Builder",
  builderAvatarUrl: null,
  builderGithubLogin: "sam",
  builderUsername: "sam",
  isWeeklyWinner: false,
  isGrandWinner: false,
  createdAt: 1,
  updatedAt: 1,
  ...over,
});

const byWeek: Record<string, Array<ReturnType<typeof card>>> = {
  "week-1": [card({ isWeeklyWinner: true }), card({ id: "s2", title: "Solo", teammateName: null, teammate: null, xHandle: null, builderUsername: null, videoUrl: null })],
  "week-2": [],
};
const winners = [{ ...card({}), slotKey: "week-1", weekId: "week-1", kind: "weekly" }];

const ctx = {
  runQuery: async (ref: unknown, args: { weekId?: string }) => {
    const name = getFunctionName(ref as never);
    if (name === "submissions:listByWeek") return byWeek[args.weekId!] ?? [];
    if (name === "submissions:listPublishedWinners") return winners;
    throw new Error("unexpected query " + name);
  },
};

type Route = { _handler: (ctx: unknown, req: Request) => Promise<Response> };
async function get(path: string): Promise<Response> {
  const match = http.lookup(path, "GET");
  assert.ok(match, "no route for " + path);
  return (match[0] as unknown as Route)._handler(ctx, new Request("https://buildbreak.sh/api" + path));
}

const week1 = await get("/gallery/week-1.md");
assert.equal(week1.status, 200);
assert.match(week1.headers.get("content-type") ?? "", /text\/markdown/);
const w1 = await week1.text();
assert.match(w1, /^# Build Break gallery Week 1\n/);
assert.match(w1, /2 approved projects for Week 1 \(Dec 14-20\)/);
assert.match(w1, /## Ship \\\*Log\\\*/);
assert.match(w1, /\*\*Week 1 Winner\*\*/);
assert.match(w1, /Tracks \\<b\\>builds\\<\/b\\> and \\\[links\\\]\./);
assert.match(w1, /\[Live app\]\(https:\/\/example\.com\/app_%28beta%29\)/);
assert.match(w1, /Built by \[Sam Builder\]\(https:\/\/buildbreak\.sh\/profile\/sam\) \(\[@builder\]\(https:\/\/x\.com\/builder\)\) \+ Pat/);
assert.match(w1, /- Built with Convex\n/);
assert.match(w1, /## Solo\n[\s\S]*Built by Sam Builder\n/);
assert.ok(!w1.includes("avatar") && !w1.includes("@example"), "no private fields");

const week2 = await (await get("/gallery/week-2.md")).text();
assert.match(week2, /0 approved projects/);
assert.match(week2, /No approved projects yet/);

const week5 = await (await get("/gallery/week-5.md")).text();
assert.match(week5, /Week 5 opens Monday, January 11 at 9:00 AM PT\./);

assert.equal((await get("/gallery/week-9.md")).status, 404);
assert.equal((await get("/gallery/week-1")).status, 404);

const all = await (await get("/gallery.md")).text();
assert.match(all, /^# Build Break gallery\n/);
assert.match(all, /2 approved projects across every week/);
assert.match(all, /- \[Week 1\]\(https:\/\/buildbreak\.sh\/api\/gallery\/week-1\.md\) \(Dec 14-20\): 2 approved projects/);
assert.match(all, /## Winners\n\n### Ship/);
assert.match(all, /## Week 2\n\nNo approved projects yet/);

console.log(w1);
console.log("Passed week files, whole gallery, winners, escaping, unknown weeks and future weeks.");
