import { v, type Infer } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";

const EARLIER_WEEK_LIMIT = 500;

// The rules allow the same app in a later week, so this informs judges and decides nothing.
// Private to admins: the earlier entry may be another builder's, or never approved.
export const repeat = v.object({
  id: v.id("submissions"),
  weekId: v.string(),
  title: v.string(),
  status: v.union(v.literal("pending"), v.literal("approved"), v.literal("rejected")),
  matches: v.array(v.union(v.literal("repo"), v.literal("demo"), v.literal("name"))),
});
export type Repeat = Infer<typeof repeat>;

type Entry = Pick<Doc<"submissions">, "userId" | "title" | "demoUrl" | "repoUrl">;
type Earlier = Entry & Pick<Doc<"submissions">, "_id" | "weekId" | "status">;

function weekNumber(weekId: string): number {
  return Number(/^week-(\d+)$/.exec(weekId)?.[1] ?? 0);
}

function repoKey(url: string): string {
  return url.trim().toLowerCase().replace(/\/+$/, "").replace(/\.git$/, "");
}

function demoKey(url: string): string {
  try {
    const { hostname, pathname, search } = new URL(url.trim());
    return hostname.replace(/^www\./, "") + pathname.replace(/\/+$/, "") + search;
  } catch {
    return url.trim();
  }
}

/** Every entry from the weeks before this one. Week 1 has none, so it reads nothing. */
export async function earlierEntries(ctx: QueryCtx, weekId: string): Promise<Array<Doc<"submissions">>> {
  const before = Array.from({ length: Math.max(0, weekNumber(weekId) - 1) }, (_, i) => `week-${i + 1}`);
  const weeks = await Promise.all(
    before.map((week) =>
      ctx.db
        .query("submissions")
        .withIndex("by_weekId", (q) => q.eq("weekId", week))
        .order("desc")
        .take(EARLIER_WEEK_LIMIT),
    ),
  );
  return weeks.flat();
}

/**
 * Finds the first week an app was entered. Links match across builders, because a teammate
 * can submit the second time. A name only counts for the same builder.
 */
export function repeatFinder(earlier: ReadonlyArray<Earlier>) {
  const index = new Map<string, Array<Earlier>>();
  const keys = (row: Entry) =>
    [
      ["repo", `repo ${repoKey(row.repoUrl)}`],
      ["demo", `demo ${demoKey(row.demoUrl)}`],
      ["name", `name ${row.userId} ${row.title.trim().toLowerCase()}`],
    ] as const;
  for (const row of earlier) {
    for (const [, key] of keys(row)) index.set(key, [...(index.get(key) ?? []), row]);
  }

  return (row: Entry): Repeat | null => {
    const found = new Map<Earlier, Repeat["matches"]>();
    for (const [kind, key] of keys(row)) {
      for (const match of index.get(key) ?? []) found.set(match, [...(found.get(match) ?? []), kind]);
    }
    const [first] = [...found].sort(
      ([a, aMatches], [b, bMatches]) =>
        weekNumber(a.weekId) - weekNumber(b.weekId) || bMatches.length - aMatches.length,
    );
    if (!first) return null;
    const [{ _id, weekId, title, status }, matches] = first;
    return { id: _id, weekId, title, status, matches };
  };
}
