import { v, type Infer } from "convex/values";

export const prizeSheet = v.object({
  hardware: v.array(
    v.object({
      partner: v.string(),
      name: v.string(),
      href: v.optional(v.string()),
      image: v.string(),
      // Optional second side, so tapping the prize turns it around (the Week 3 jacket).
      back: v.optional(v.string()),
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

// Weeks released from a private sheet. Week 1's list ships in the bundle instead.
export const PRIZE_WEEKS = {
  "week-2": {
    label: "Week 2",
    releaseAt: Date.parse("2026-12-21T17:00:00Z"),
    closesAt: Date.parse("2026-12-28T08:00:00Z"),
    hardware: 5,
    offers: 12,
  },
  "week-3": {
    label: "Week 3",
    releaseAt: Date.parse("2026-12-28T17:00:00Z"),
    closesAt: Date.parse("2027-01-04T08:00:00Z"),
    hardware: 4,
    offers: 13,
  },
} as const;
export type PrizeWeek = keyof typeof PRIZE_WEEKS;
export const prizeWeek = v.union(v.literal("week-2"), v.literal("week-3"));
