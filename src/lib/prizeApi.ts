import { makeFunctionReference } from "convex/server";
import type { PrizeSheet } from "../../convex/prizeModel";

type Review = {
  sheet: PrizeSheet;
  revision: number;
  status: "draft" | "queued" | "live";
};

// Static builds can run before Convex code generation.
export const prizes = {
  published: makeFunctionReference<
    "query",
    Record<string, never>,
    PrizeSheet | null
  >("prizes:published"),
  review: makeFunctionReference<"query", Record<string, never>, Review | null>(
    "prizes:review",
  ),
  stage: makeFunctionReference<
    "mutation",
    { sheet: PrizeSheet; revision: number },
    null
  >("prizes:stage"),
  queue: makeFunctionReference<
    "mutation",
    { revision: number; cancel: boolean; immediate: boolean },
    null
  >("prizes:queue"),
};
