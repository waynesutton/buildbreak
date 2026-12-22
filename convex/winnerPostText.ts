import { fitText } from "./aiText";

// Builds the X post for a picked winner. The AI only writes the sentence about the app.
// Names, handles and links come from the entry, so a model can't get them wrong.

export const POST_LIMIT = 280;
const SITE = "https://buildbreak.sh";
const LINK = /https?:\/\/\S+|\b[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}(?:\/\S*)?/gi;

/** X counts any link as 23, and emoji or CJK characters as 2. */
export function postLength(text: string): number {
  let links = 0;
  const rest = text.normalize("NFC").replace(LINK, () => {
    links += 1;
    return "";
  });
  let total = links * 23;
  for (const char of rest) {
    const code = char.codePointAt(0)!;
    const single =
      code <= 4351 ||
      (code >= 8192 && code <= 8205) ||
      (code >= 8208 && code <= 8223) ||
      (code >= 8242 && code <= 8247);
    total += single ? 1 : 2;
  }
  return total;
}

/** Builder text reaches the model, so links, tags, hashtags and emoji never pass through. */
export function cleanBlurb(raw: string): string {
  const text = raw
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, "")
    .replace(/\s*\u2014\s*/g, ", ")
    .replace(/[@#](?=\w)/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .trim();
  if (!text) return "";
  return /[.!?…]$/.test(text) ? text : text + ".";
}

export type WinnerPostParts = {
  slotKey: string;
  weekId: string;
  title: string;
  builderName: string;
  xHandle?: string;
  teammateName?: string;
  teammate?: string;
  blurb: string;
  demoUrl: string;
  repoUrl: string;
};

function person(name: string | undefined, handle: string | undefined): string {
  const clean = handle?.trim().replace(/^@/, "");
  return clean ? "@" + clean : fitText((name ?? "").replace(/@/g, ""), 40);
}

export function composePost(parts: WinnerPostParts): string {
  const builders = [
    person(parts.builderName, parts.xHandle),
    person(parts.teammateName, parts.teammate),
  ].filter(Boolean);
  const prize =
    parts.slotKey === "grand"
      ? "the Build Break Grand Prize"
      : `Week ${parts.slotKey.replace("week-", "")} of Build Break`;
  const title = fitText(parts.title.replace(/\s+/g, " ").replace(/@/g, ""), 60);
  const headline = `${title} by ${builders.join(" and ")} won ${prize}.`;
  const links = `App: ${parts.demoUrl}\nCode: ${parts.repoUrl}`;
  const gallery = `\nMore builds: ${SITE}/gallery?week=${parts.weekId}`;
  const build = (blurb: string, end: string) => [headline, blurb, end].filter(Boolean).join("\n\n");

  // The gallery link is the first thing to go when space is tight, then words.
  const full = build(parts.blurb, links + gallery);
  if (postLength(full) <= POST_LIMIT) return full;
  const short = build(parts.blurb, links);
  if (postLength(short) <= POST_LIMIT) return short;
  for (let max = parts.blurb.length - 1; max > 20; max -= 1) {
    const fitted = build(fitText(parts.blurb, max), links);
    if (postLength(fitted) <= POST_LIMIT) return fitted;
  }
  return build("", links);
}
