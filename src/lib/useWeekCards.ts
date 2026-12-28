import { useMemo } from "react";
import { useQueries } from "convex/react";
import { approvedCountRef, type GalleryCard, listByWeekRef } from "./convexApi";

// listByWeek stops here, so a fuller week needs its own count.
const CARD_LIMIT = 200;

export type WeekCard = GalleryCard & { weekId: string };

function unwrap<T>(result: unknown): T | undefined {
  // useQueries returns errors as values. Throw them, the same as useQuery does.
  if (result instanceof Error) throw result;
  return result as T | undefined;
}

/** Live gallery cards for one or more weeks, plus how many are approved in total. */
export function useWeekCards(weekIds: ReadonlyArray<string>): {
  cards: Array<WeekCard> | undefined;
  total: number | undefined;
} {
  const key = weekIds.join(",");
  const cardQueries = useMemo(
    () =>
      Object.fromEntries(
        key.split(",").filter(Boolean).map((weekId) => [weekId, { query: listByWeekRef, args: { weekId } }]),
      ),
    [key],
  );
  const results = useQueries(cardQueries);

  const weeks = Object.keys(cardQueries).map((weekId) => ({
    weekId,
    cards: unwrap<Array<GalleryCard>>(results[weekId]),
  }));
  const fullKey = weeks.filter((w) => (w.cards?.length ?? 0) >= CARD_LIMIT).map((w) => w.weekId).join(",");
  const countQueries = useMemo(
    () =>
      Object.fromEntries(
        fullKey.split(",").filter(Boolean).map((weekId) => [weekId, { query: approvedCountRef, args: { weekId } }]),
      ),
    [fullKey],
  );
  const counts = useQueries(countQueries);

  const cards = useMemo(() => {
    const all: Array<WeekCard> = [];
    const ids = Object.keys(cardQueries);
    if (ids.length === 0) return undefined;
    for (const weekId of ids) {
      const list = unwrap<Array<GalleryCard>>(results[weekId]);
      // Wait for every week, so a search never looks finished while some are missing.
      if (list === undefined) return undefined;
      for (const card of list) all.push({ ...card, weekId });
    }
    return all;
  }, [cardQueries, results]);

  let total: number | undefined = cards === undefined ? undefined : 0;
  for (const week of weeks) {
    const full = (week.cards?.length ?? 0) >= CARD_LIMIT;
    const count = full ? unwrap<number>(counts[week.weekId]) : week.cards?.length;
    total = total === undefined || count === undefined ? undefined : total + count;
  }
  return { cards, total };
}
