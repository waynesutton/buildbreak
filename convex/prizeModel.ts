import { v, type Infer } from "convex/values";

export const prizeSheet = v.object({
  hardware: v.array(
    v.object({
      partner: v.string(),
      name: v.string(),
      href: v.optional(v.string()),
      image: v.string(),
      teamLimit: v.boolean(),
    }),
  ),
  offers: v.array(
    v.object({
      partner: v.string(),
      amount: v.string(),
      description: v.string(),
      href: v.string(),
    }),
  ),
});
export type PrizeSheet = Infer<typeof prizeSheet>;
export const releaseAt = Date.parse("2026-12-21T17:00:00Z");
export const closesAt = Date.parse("2026-12-28T08:00:00Z");
