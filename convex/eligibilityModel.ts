import { v, type Infer } from "convex/values";
// Only "flag" and "todo" hold an entry back. "note" is something a judge may want to know.
export const check = v.object({
  key: v.union(
    v.literal("demo"),
    v.literal("repo"),
    v.literal("started"),
    v.literal("log"),
    v.literal("convex"),
    v.literal("partner"),
  ),
  state: v.union(v.literal("ok"), v.literal("flag"), v.literal("todo"), v.literal("note")),
  text: v.string(),
  detail: v.optional(v.string()),
});
export type Check = Infer<typeof check>;

export const report = v.object({
  // Missing on results saved before Dec 22, which also flagged undetected partners.
  checks: v.optional(v.array(check)),
  flags: v.array(v.string()),
  incomplete: v.array(v.string()),
  evidence: v.array(v.string()),
});
export const eligibility = v.object({
  queuedAt: v.number(),
  finishedAt: v.optional(v.number()),
  result: v.optional(report),
});
export type Eligibility = Infer<typeof eligibility>;
