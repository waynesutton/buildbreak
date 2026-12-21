// Run with node --test scripts/test-eligibility.mjs. No live services or credentials.
import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { createRequire } from "node:module";

const bundle = await build({
  stdin: {
    contents: ["scan", "admin", "submissions", "eligibility"]
      .map((name) => `export * as ${name} from "./convex/${name}.ts"`)
      .join("\n"),
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: "node",
  format: "cjs",
  write: false,
  define: { "process.env.GITHUB_TOKEN": "undefined" },
});
const exports = {};
new Function("require", "module", bundle.outputFiles[0].text)(
  createRequire(import.meta.url),
  exports,
);
const { scan, admin, submissions, eligibility } = exports.exports;
const entry = {
  weekId: "week-1",
  demoUrl: "https://127.0.0.1",
  repoUrl: "https://github.com/waynesutton/buildbreak",
  title: "Build Break",
  summary: "Event",
  stack: ["convex", "workos"],
};

test("rejects nonpublic, credentialed and nonstandard demo destinations before connecting", async () => {
  for (const url of [
    "http://localhost",
    "https://[::1]",
    "https://10.1.2.3",
    "https://0x7f000001",
    "https://169.254.169.254",
    "https://100.64.0.1",
    "https://192.168.0.1",
    "https://user@1.1.1.1",
    "https://1.1.1.1:8080",
  ]) {
    await assert.rejects(scan.demoStatus(new URL(url)));
  }
});

test("stack detection recognizes paths, packages, environment references and hosts", () => {
  const found = scan.detect(
    ["app/convex/schema.ts"],
    '"@sentry/node" process.env.WORKOS_API_KEY https://api.hedra.com',
  );
  assert.deepEqual([...found].sort(), ["convex", "hedra", "sentry", "workos"]);
  assert.equal(scan.detect([], '"convex-other"').size, 0);
});

test("unavailable checks are distinct from flags and repo contents stay out of results", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response("", { status: 429 }));
  assert.equal((await scan.inspect(entry)).flags.length, 0);
  fetch.mock.mockImplementation(async () => new Response("", { status: 404 }));
  assert.match((await scan.inspect(entry)).flags[0], /public repository/);
  fetch.mock.mockImplementation(async (url) => {
    if (url.includes("git/trees"))
      return Response.json({ tree: [{ type: "blob", path: "package.json", size: 42 }] });
    if (url.includes("raw.githubusercontent"))
      return new Response('{"dependencies":{"convex":"never-store-this"}}');
    return Response.json({ private: false, visibility: "public", created_at: "2026-12-01" });
  });
  const result = await scan.inspect(entry);
  assert.match(result.flags.join(), /before Dec 14/);
  assert.match(result.flags.join(), /WorkOS not detected/i);
  assert.ok(result.evidence.includes("Convex signal"));
  assert.ok(!JSON.stringify(result).includes("never-store-this"));
});

test("duplicate links clear when the other submission leaves the week", () => {
  const pair = eligibility.duplicateFlags([
    entry,
    { ...entry, repoUrl: entry.repoUrl.toUpperCase() + ".git" },
  ]);
  assert.deepEqual(
    pair.map((flags) => flags.length),
    [2, 2],
  );
  assert.deepEqual(eligibility.duplicateFlags([entry]), [[]]);
});

test("non-admins cannot view or schedule checks", async () => {
  const ctx = { auth: { getUserIdentity: async () => null } };
  for (const fn of [admin.listSubmissions, admin.checkEligibility]) {
    await assert.rejects(fn._handler(ctx, { weekId: entry.weekId }), /Sign in/);
  }
});

test("new saves schedule checks, edits supersede stale jobs and reports stay private", async (t) => {
  t.mock.method(Date, "now", () => Date.UTC(2026, 11, 15));
  let row = null;
  const jobs = [];
  const query = { withIndex: () => query, unique: async () => row, take: async () => [row] };
  const ctx = {
    auth: { getUserIdentity: async () => ({ subject: "session" }) },
    runQuery: async () => ({ userId: "builder" }),
    db: {
      query: () => query,
      get: async (table) => (table === "users" ? {} : row),
      insert: async (_, fields) => {
        row = { ...fields, _id: "entry" };
        return row._id;
      },
      patch: async (_, id, fields) => Object.assign(row, fields),
    },
    scheduler: { runAfter: async (_, fn, job) => jobs.push(job) },
  };
  for (let i = 0; i < 2; i++) {
    assert.equal((await submissions.upsertMySubmission._handler(ctx, entry)).status, "saved");
  }
  assert.equal(jobs.length, 2);
  const result = { flags: ["private finding"], incomplete: [], evidence: [] };
  await eligibility.finish._handler(ctx, { ...jobs[0], result });
  assert.equal(row.eligibility.result, undefined);
  await eligibility.finish._handler(ctx, { ...jobs[1], result });
  assert.deepEqual(row.eligibility.result, result);
  assert.equal(row.status, "pending");
  row.status = "approved";
  for (const fn of [submissions.mySubmissions, submissions.listByWeek]) {
    const [card] = await fn._handler(ctx, { weekId: entry.weekId });
    assert.ok(!("eligibility" in card));
  }
});

test("weekly batch only queues unchecked pending rows once and allows individual retries", async () => {
  const rows = ["pending", "approved", "rejected", "pending"].map((status, i) => ({
    _id: String(i),
    weekId: entry.weekId,
    status,
    eligibility:
      i === 3
        ? {
            queuedAt: 1,
            result: { flags: [], incomplete: ["Unavailable"], evidence: [] },
          }
        : undefined,
  }));
  const jobs = [];
  const query = { withIndex: () => query, order: () => query, take: async () => rows };
  const ctx = {
    auth: { getUserIdentity: async () => ({ subject: "session" }) },
    runQuery: async () => ({ userId: "reviewer" }),
    db: {
      query: () => query,
      get: async (table, id) => (table === "users" ? { isAdmin: true } : rows[id]),
      patch: async (_, id, fields) => Object.assign(rows[id], fields),
    },
    scheduler: { runAfter: async (_, fn, job) => jobs.push(job.id) },
  };
  for (const id of [undefined, undefined, "3", "3"]) {
    await admin.checkEligibility._handler(ctx, { weekId: entry.weekId, id });
  }
  assert.deepEqual(jobs, ["0", "3"]);
});

test("weekly approval skips historical, manually reviewed, flagged, incomplete and duplicate entries", async () => {
  const clean = { flags: [], incomplete: [], evidence: ["Public repo", "Convex signal"] };
  async function finish(overrides = {}, result = clean, other = [], active = true) {
    const row = {
      ...entry,
      _id: "row",
      eligibility: { queuedAt: 7 },
      status: "pending",
      approvalWindow: "window",
      updatedAt: 9,
      ...overrides,
    };
    const query = { withIndex: () => query, take: async () => [row, ...other] };
    const ctx = {
      db: {
        get: async (table) =>
          table === "submissions" ? row : active ? { weekId: entry.weekId, closesAt: 10 } : null,
        query: () => query,
        patch: async (_, id, patch) => Object.assign(row, patch),
      },
    };
    await eligibility.finish._handler(ctx, { id: "row", queuedAt: 7, result });
    return row;
  }
  assert.equal((await finish()).autoApproved, true);
  assert.equal((await finish()).status, "approved");
  assert.equal((await finish({ approvalWindow: undefined })).status, "pending");
  assert.equal((await finish({ updatedAt: 10 })).status, "pending");
  assert.equal((await finish({ status: "rejected" })).status, "rejected");
  assert.equal((await finish({}, clean, [], false)).status, "pending");
  assert.equal((await finish({}, clean, [entry])).status, "pending");
  for (const result of [
    { ...clean, flags: ["flag"] },
    { ...clean, incomplete: ["unknown"] },
    { ...clean, evidence: [] },
  ]) {
    assert.equal((await finish({}, result)).status, "pending");
  }
});

test("super admins alone can enable the open week and disabling invalidates the window", async (t) => {
  const previous = process.env.SUPER_ADMIN_EMAILS;
  process.env.SUPER_ADMIN_EMAILS = "reviewer";
  t.after(() => {
    if (previous === undefined) delete process.env.SUPER_ADMIN_EMAILS;
    else process.env.SUPER_ADMIN_EMAILS = previous;
  });
  let setting = null,
    verified = false;
  const ctx = {
    auth: { getUserIdentity: async () => ({ subject: "session" }) },
    runQuery: async () => ({ userId: "admin" }),
    db: {
      get: async () => ({ isAdmin: true }),
      query: (table) => ({
        withIndex: () => ({
          unique: async () =>
            table === "userContacts" ? { emailVerified: verified, email: "reviewer" } : setting,
        }),
      }),
      insert: async (_, fields) => {
        setting = { ...fields, _id: "window" };
      },
      delete: async () => {
        setting = null;
      },
    },
  };
  const set = (enabled, weekId = "week-1") =>
    admin.setAutoApproval._handler(ctx, { enabled, weekId });
  let now = Date.UTC(2026, 11, 21, 8) - 1;
  t.mock.method(Date, "now", () => now);
  await assert.rejects(set(true), /Super admins/);
  verified = true;
  await set(true);
  assert.equal(setting.weekId, "week-1");
  await set(false);
  assert.equal(setting, null);
  now++;
  await assert.rejects(set(true), /closed/);
  await assert.rejects(set(true, "week-2"), /closed/);
  now += 9 * 3600000;
  await set(true, "week-2");
  assert.equal(setting.weekId, "week-2");
});

test("public weekly count includes only approved rows past the card limit", async () => {
  const filters = {};
  const index = {
    eq(key, value) {
      filters[key] = value;
      return index;
    },
  };
  const db = {
    query: () => ({
      withIndex(name, select) {
        assert.equal(name, "by_weekId_and_status");
        select(index);
        return Array(205).fill({});
      },
    }),
  };
  assert.equal(await submissions.approvedCount._handler({ db }, { weekId: "week-2" }), 205);
  assert.deepEqual(filters, { weekId: "week-2", status: "approved" });
});
