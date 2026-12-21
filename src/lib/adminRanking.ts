export type Place = { place: number; tied: boolean };

/** Places by value, highest first. Equal values share a place, and null means not ranked. */
export function rankPlaces<T extends { id: string }>(
  rows: ReadonlyArray<T>,
  value: (row: T) => number | null,
): Map<string, Place> {
  const scored = rows.flatMap((row) => {
    const score = value(row);
    return score === null ? [] : [{ id: row.id, score }];
  });
  return new Map(
    scored.map(({ id, score }) => [
      id,
      {
        place: 1 + scored.filter((other) => other.score > score).length,
        tied: scored.some((other) => other.id !== id && other.score === score),
      },
    ]),
  );
}

export function ordinal(place: number): string {
  const lastTwo = place % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${place}th`;
  return place + (["th", "st", "nd", "rd"][place % 10] ?? "th");
}
