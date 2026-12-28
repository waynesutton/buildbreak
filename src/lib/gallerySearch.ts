import { filterAndSortGallery, type GallerySort, type GallerySortable, stackNameById } from "./submissionFilters";

/** The public fields a visitor can search on a gallery card. */
export interface GallerySearchable {
  title: string;
  summary: string;
  demoUrl: string;
  repoUrl: string;
  stack: ReadonlyArray<string>;
  builderName: string;
  builderUsername: string | null;
  builderGithubLogin: string | null;
  xHandle: string | null;
  teammateName: string | null;
  teammate: string | null;
}

// Lowercase without accents, so "jose" finds "José".
function fold(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase();
}

/** Splits a search into words. Handles lose their @ and pasted links lose their prefix. */
export function searchTerms(query: string): Array<string> {
  return fold(query)
    .split(/\s+/)
    .map((term) => term.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/^@+/, "").replace(/\/+$/, ""))
    .filter((term) => term.length > 0);
}

const WORD_CHAR = /[\p{L}\p{N}]/u;

// 0 for no match, 1 inside a word, 2 at the start of one.
function matchStrength(text: string, term: string): 0 | 1 | 2 {
  let found: 0 | 1 = 0;
  for (let at = text.indexOf(term); at !== -1; at = text.indexOf(term, at + 1)) {
    if (at === 0 || !WORD_CHAR.test(text[at - 1])) return 2;
    found = 1;
  }
  // One and two letter searches would hit inside most words: "ai" is in "email".
  return /^[a-z0-9]{1,2}$/.test(term) ? 0 : found;
}

/**
 * How well a card matches every search word, or 0 when any word is missing.
 * Title beats people, people beat partners, and partners beat the description.
 */
export function gallerySearchScore(card: GallerySearchable, terms: ReadonlyArray<string>): number {
  const fields: Array<[weight: number, text: string]> = [
    [4, fold(card.title)],
    [
      3,
      fold(
        [
          card.builderName,
          card.builderUsername,
          card.builderGithubLogin,
          card.xHandle,
          card.teammateName,
          card.teammate,
        ]
          .filter((value) => value !== null)
          .join("\n"),
      ),
    ],
    [2, fold(card.stack.map((id) => stackNameById(id) ?? "").join("\n"))],
    [1, fold(card.summary)],
  ];
  // Links only count for searches that look like one. Otherwise "app" finds every
  // vercel.app address.
  const links = fold(card.demoUrl + "\n" + card.repoUrl);

  let score = 0;
  for (const term of terms) {
    let best = 0;
    for (const [weight, text] of fields) {
      const strength = matchStrength(text, term);
      if (strength > 0) best = Math.max(best, weight * 2 + strength);
    }
    if (best === 0 && /[./]/.test(term) && links.includes(term)) best = 1;
    if (best === 0) return 0;
    score += best;
  }
  return score;
}

/** Cards that match every search word, in their original order. No words matches all. */
export function searchGallery<T extends GallerySearchable>(
  cards: ReadonlyArray<T>,
  terms: ReadonlyArray<string>,
): Array<T> {
  return terms.length === 0 ? [...cards] : cards.filter((card) => gallerySearchScore(card, terms) > 0);
}

/**
 * Applies the stack filter and sort to matched cards. During a search the default sort
 * becomes best match, with the usual winners-then-newest order breaking ties.
 */
export function arrangeGallery<T extends GallerySearchable & GallerySortable>(
  matches: ReadonlyArray<T>,
  options: { terms: ReadonlyArray<string>; sort: GallerySort; stackId: string },
): Array<T> {
  const sorted = filterAndSortGallery(matches, options);
  if (options.terms.length === 0 || options.sort !== "recent") return sorted;
  const scores = new Map(sorted.map((card) => [card, gallerySearchScore(card, options.terms)]));
  return sorted.sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0));
}
