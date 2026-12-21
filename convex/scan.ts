"use node";

import { resolve4 } from "node:dns/promises";
import { get } from "node:https";
import { BlockList, isIPv4 } from "node:net";
import { v, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import type { report } from "./eligibilityModel";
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

async function repository(entry: Entry, result: Report) {
  const slug = entry.repoUrl
    .match(/^https:\/\/github\.com\/([\w-]+\/[\w.-]+)\/?$/)?.[1]
    ?.replace(/\.git$/i, "");
  if (!slug || /^\.+$/.test(slug.split("/")[1])) throw Error();
  const api = "https://api.github.com/repos/" + slug;
  let metadata: { private: boolean; visibility: string; created_at: string };
  try {
    metadata = JSON.parse(await read(api, 100000));
  } catch (error) {
    if (!(error instanceof Error && error.message === "404")) throw error;
    result.flags.push("GitHub could not find a public repository at this URL.");
    return;
  }
  if (metadata.private !== false || metadata.visibility !== "public") {
    result.flags.push("Repository is not public.");
    return;
  }
  result.evidence.push("Public repo");
  if (metadata.created_at < "2026-12-14T08:00:00Z") {
    result.flags.push("Repository created before Dec 14. Check for starter code.");
  } else {
    const commits = JSON.parse(
      await read(api + "/commits?until=2026-12-14T07:59:59Z&per_page=1", 100000),
    );
    if (commits.length)
      result.flags.push("Commit history predates Dec 14. Check for starter code.");
  }
  const tree: { truncated: boolean; tree: { type: string; path: string; size?: number }[] } =
    JSON.parse(await read(api + "/git/trees/HEAD?recursive=1", 2000000));
  if (tree.truncated) result.incomplete.push("GitHub returned a partial file list.");
  const files = tree.tree.filter(
    (f) => f.type === "blob" && !/(^|\/)(node_modules|dist|vendor|_generated)\//.test(f.path),
  );
  const paths = files.map((f) => f.path);
  if (paths.some((p) => /(^|\/)hackathon\.md$/i.test(p))) result.evidence.push("Build log found");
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
        result.incomplete.push("Some repository files could not be read.");
        return "";
      }
    }),
  );
  result.evidence.push(contents.filter(Boolean).length + " files sampled");
  const found = detect(paths, contents.join("\n"));
  const claimed = new Set(["convex", ...entry.stack]);
  if (claimed.size < 2) result.flags.push("No partner declared.");
  for (const id of claimed) {
    const name = site.partners.find((p) => p.id === id)?.name ?? id;
    if (found.has(id)) result.evidence.push(name + " signal");
    else if (!result.incomplete.length) result.flags.push(name + " not detected in sampled files.");
  }
}

export async function inspect(entry: Entry): Promise<Report> {
  const result: Report = { flags: [], incomplete: [], evidence: [] };
  const repoResult: Report = { flags: [], incomplete: [], evidence: [] };
  const repo = repository(entry, repoResult).catch(() => {
    repoResult.incomplete.push("GitHub check incomplete. Check access or rate limits and retry.");
  });
  try {
    const status = await demoStatus(new URL(entry.demoUrl));
    if (status >= 200 && status < 300) result.evidence.push("Demo HTTP " + status);
    else if ([401, 403, 429, 503].includes(status))
      result.incomplete.push("Demo returned HTTP " + status + ". Check manually.");
    else result.flags.push("Demo returned HTTP " + status + ".");
  } catch {
    result.incomplete.push("Demo reachability could not be verified.");
  }
  await repo;
  result.flags.push(...repoResult.flags);
  result.evidence.push(...repoResult.evidence);
  result.incomplete = [...new Set([...result.incomplete, ...repoResult.incomplete])];
  return result;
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
