"use node";

import { resolve4 } from "node:dns/promises";
import { get } from "node:https";
import { BlockList, isIPv4 } from "node:net";
import { v, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import type { Check, report } from "./eligibilityModel";
import signals from "../src/data/partner-signals.json";
import site from "../src/data/site-content.json";

type Report = Infer<typeof report>;
type Entry = { demoUrl: string; repoUrl: string; stack: string[] };
const blocked = new BlockList();
for (const range of [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "192.88.99.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "224.0.0.0/3",
  "168.63.129.16/32",
]) {
  const [ip, bits] = range.split("/");
  blocked.addSubnet(ip, Number(bits));
}

// Pin the validated address for each hop. Never forward cookies or GitHub credentials.
export async function demoStatus(url: URL, hops = 0): Promise<number> {
  if (
    hops > 4 ||
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    !url.hostname.includes(".") ||
    url.hostname.startsWith("[")
  )
    throw Error();
  const address = isIPv4(url.hostname) ? url.hostname : (await resolve4(url.hostname))[0];
  if (!address || !isIPv4(address) || blocked.check(address)) throw Error();
  const response = await new Promise<{ status: number; location?: string }>((resolve, reject) => {
    get(
      url,
      {
        agent: false,
        family: 4,
        signal: AbortSignal.timeout(5000),
        lookup: (_, __, callback) => callback(null, address, 4),
      },
      (res) => {
        resolve({ status: res.statusCode ?? 0, location: res.headers.location });
        res.destroy();
      },
    ).on("error", reject);
  });
  if (response.status >= 300 && response.status < 400 && response.location) {
    return demoStatus(new URL(response.location, url), hops + 1);
  }
  return response.status;
}

async function read(url: string, limit: number) {
  const headers: Record<string, string> = { "User-Agent": "BuildBreak-Eligibility" };
  if (url.startsWith("https://api.github.com/") && process.env.GITHUB_TOKEN) {
    headers.Authorization = "Bearer " + process.env.GITHUB_TOKEN;
  }
  const res = await fetch(url, { headers, redirect: "manual", signal: AbortSignal.timeout(7000) });
  if (!res.ok || !res.body) {
    await res.body?.cancel();
    throw new Error(String(res.status));
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.length;
      if (bytes > limit) throw Error();
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}

type Signals = { packages?: string[]; hosts?: string[]; files?: string[]; env?: string[] };
export function detect(paths: string[], source: string) {
  const packages = new Set(Array.from(source.matchAll(/["']([@\w./-]+)["']/g), (m) => m[1]));
  const found = new Set<string>();
  for (const [id, rule] of Object.entries<Signals>(signals)) {
    if (
      rule.files?.some((file) => paths.some((path) => ("/" + path).includes("/" + file))) ||
      rule.hosts?.some((host) => source.includes(host)) ||
      rule.env?.some((key) => new RegExp("\\b" + key + "\\b").test(source)) ||
      rule.packages?.some((pkg) =>
        pkg.endsWith("*")
          ? [...packages].some((name) => name.startsWith(pkg.slice(0, -1)))
          : packages.has(pkg),
      )
    ) {
      found.add(id);
    }
  }
  return found;
}

type Row = Omit<Check, "key">;
type RepoKey = "repo" | "started" | "log" | "convex";
const NEEDS_PUBLIC: Row = { state: "note", text: "Not checked", detail: "Needs a public repository." };

const partnerName = (id: string) => site.partners.find((p) => p.id === id)?.name ?? id;

/** Fills in rows as answers arrive, so a failure partway leaves the rest marked "todo". */
async function repository(entry: Entry, rows: Record<RepoKey, Row>, partners: Map<string, Row>) {
  const slug = entry.repoUrl
    .match(/^https:\/\/github\.com\/([\w-]+\/[\w.-]+)\/?$/)?.[1]
    ?.replace(/\.git$/i, "");
  if (!slug || /^\.+$/.test(slug.split("/")[1])) throw Error();
  const api = "https://api.github.com/repos/" + slug;
  const unavailable = (text: string, detail: string) => {
    rows.repo = { state: "flag", text, detail };
    rows.started = rows.log = rows.convex = NEEDS_PUBLIC;
    for (const id of partners.keys())
      partners.set(id, { state: "note", text: partnerName(id) + " not checked" });
  };
  let metadata: { private: boolean; visibility: string; created_at: string };
  try {
    metadata = JSON.parse(await read(api, 100000));
  } catch (error) {
    if (!(error instanceof Error && error.message === "404")) throw error;
    return unavailable("Not found", "GitHub has no public repository at this link.");
  }
  if (metadata.private !== false || metadata.visibility !== "public") {
    return unavailable("Not public", "Ask the builder to make it public.");
  }
  rows.repo = { state: "ok", text: "Public" };
  if (metadata.created_at < "2026-12-14T08:00:00Z") {
    rows.started = {
      state: "flag",
      text: "Repository created before Dec 14",
      detail: "Check for starter code.",
    };
  } else {
    const commits = JSON.parse(
      await read(api + "/commits?until=2026-12-14T07:59:59Z&per_page=1", 100000),
    );
    rows.started = commits.length
      ? { state: "flag", text: "Has commits from before Dec 14", detail: "Check for starter code." }
      : { state: "ok", text: "On or after Dec 14" };
  }
  const tree: { truncated: boolean; tree: { type: string; path: string; size?: number }[] } =
    JSON.parse(await read(api + "/git/trees/HEAD?recursive=1", 2000000));
  const partial = "GitHub returned a partial file list. Check the repository by hand.";
  const files = tree.tree.filter(
    (f) => f.type === "blob" && !/(^|\/)(node_modules|dist|vendor|_generated)\//.test(f.path),
  );
  const paths = files.map((f) => f.path);
  if (paths.some((p) => /(^|\/)hackathon\.md$/i.test(p)))
    rows.log = { state: "ok", text: "hackathon.md found" };
  else if (tree.truncated) rows.log = { state: "todo", text: "Not confirmed", detail: partial };
  else
    rows.log = {
      state: "flag",
      text: "No hackathon.md in the repo",
      detail: "Ask the builder to add one.",
    };
  const priority = (p: string) =>
    /(^|\/)package\.json$/.test(p) ? 0 : /(^|\/)convex\//.test(p) ? 1 : 2;
  const sample = files
    .filter(
      (f) =>
        (f.size ?? Infinity) <= 80000 &&
        /(^|\/)package\.json$|\.(tsx?|jsx?|mjs|py|go|rs)$/.test(f.path),
    )
    .sort((a, b) => priority(a.path) - priority(b.path))
    .slice(0, 12);
  let unread = false;
  const contents = await Promise.all(
    sample.map(async (f) => {
      try {
        return await read(
          "https://raw.githubusercontent.com/" +
            slug +
            "/HEAD/" +
            f.path.split("/").map(encodeURIComponent).join("/"),
          80000,
        );
      } catch {
        unread = true;
        return "";
      }
    }),
  );
  const found = detect(paths, contents.join("\n"));
  const count = contents.filter(Boolean).length;
  const looked = count === 1 ? "the 1 file read" : `the ${count} files read`;
  if (found.has("convex")) rows.convex = { state: "ok", text: "Found in code" };
  else if (tree.truncated || unread)
    rows.convex = {
      state: "todo",
      text: "Not confirmed",
      detail: tree.truncated ? partial : "Some files couldn't be read. Recheck in a minute.",
    };
  else rows.convex = { state: "flag", text: "Not found in " + looked };
  // Only a few files are read, so a partner we can't see is a note and never a flag.
  for (const id of partners.keys())
    partners.set(
      id,
      found.has(id)
        ? { state: "ok", text: partnerName(id) + " found in code" }
        : { state: "note", text: `${partnerName(id)} not seen in ${looked}` },
    );
}

async function demo(url: string): Promise<Row> {
  try {
    const status = await demoStatus(new URL(url));
    if (status >= 200 && status < 300) return { state: "ok", text: "Opens, HTTP " + status };
    if ([401, 403, 429, 503].includes(status))
      return {
        state: "todo",
        text: "Not confirmed",
        detail: `HTTP ${status}. Open the link to check.`,
      };
    return {
      state: "flag",
      text: status === 404 ? "Not found" : "Doesn't open",
      detail: `HTTP ${status}. Open the link to confirm.`,
    };
  } catch {
    return {
      state: "todo",
      text: "Not confirmed",
      detail: "The link couldn't be reached. Open it to check.",
    };
  }
}

export async function inspect(entry: Entry): Promise<Report> {
  const waiting: Row = { state: "todo", text: "Not checked" };
  const rows: Record<RepoKey, Row> = {
    repo: waiting,
    started: waiting,
    log: waiting,
    convex: waiting,
  };
  const partners = new Map<string, Row>(
    [...new Set(entry.stack)]
      .filter((id) => id !== "convex")
      .map((id) => [id, { state: "note", text: partnerName(id) + " not checked" }]),
  );
  const [live] = await Promise.all([
    demo(entry.demoUrl),
    repository(entry, rows, partners).catch(() => {
      // One reason on the first row that didn't finish covers the rest.
      const key = (Object.keys(rows) as RepoKey[]).find((k) => rows[k] === waiting);
      if (key)
        rows[key] = { ...waiting, detail: "GitHub didn't answer. Recheck in a few minutes." };
    }),
  ]);
  const checks: Check[] = [
    { key: "demo", ...live },
    { key: "repo", ...rows.repo },
    { key: "started", ...rows.started },
    { key: "log", ...rows.log },
    { key: "convex", ...rows.convex },
    ...[...partners.values()].map((row) => ({ key: "partner" as const, ...row })),
  ];
  if (!partners.size) checks.push({ key: "partner", state: "flag", text: "No partner picked" });
  const texts = (state: Check["state"]) =>
    checks.filter((c) => c.state === state).map((c) => c.text);
  return { checks, flags: texts("flag"), incomplete: texts("todo"), evidence: texts("ok") };
}

export const run = internalAction({
  args: { id: v.id("submissions"), queuedAt: v.number() },
  returns: v.null(),
  handler: async (ctx, job) => {
    const entry = await ctx.runQuery(internal.eligibility.input, job);
    if (entry)
      await ctx.runMutation(internal.eligibility.finish, { ...job, result: await inspect(entry) });
    return null;
  },
});
