import { v, type Infer } from "convex/values";
export const report = v.object({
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
