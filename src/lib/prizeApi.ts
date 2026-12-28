import { makeFunctionReference } from "convex/server";
import type { PrizeSheet, PrizeWeek } from "../../convex/prizeModel";

type Review = {
  sheet: PrizeSheet;
  revision: number;
  status: "draft" | "queued" | "live";
};

export type PrizeSheets = Partial<Record<string, PrizeSheet>>;

// Static builds can run before Convex code generation.
export const prizes = {
  publishedWeeks: makeFunctionReference<"query", Record<string, never>, PrizeSheets>(
    "prizes:publishedWeeks",
  ),
  review: makeFunctionReference<"query", { week: PrizeWeek }, Review | null>(
    "prizes:review",
  ),
  stage: makeFunctionReference<
    "mutation",
    { sheet: PrizeSheet; revision: number; week: PrizeWeek },
    null
  >("prizes:stage"),
  queue: makeFunctionReference<
    "mutation",
    { revision: number; cancel: boolean; immediate: boolean; week: PrizeWeek },
    null
  >("prizes:queue"),
};
