// Length limits for AI review text. Plain functions, shared by the scanner and the admin.

function wholeWords(head: string): string {
  return head.replace(/\s+\S*$/, "").replace(/[\s,;:(–-]+$/, "") + "…";
}

/** Fits text in a limit without cutting a word: ends on a full sentence, or on a word with an ellipsis. */
export function fitText(value: unknown, max: number): string {
  const text = String(value ?? "").trim();
  if (text.length <= max) return text;
  const head = text.slice(0, max - 1);
  const sentence = Math.max(...[". ", "! ", "? "].map((mark) => head.lastIndexOf(mark)));
  return sentence >= max / 2 ? head.slice(0, sentence + 1) : wholeWords(head);
}

// Scans before Dec 22, 2026 were cut at exactly these lengths, often inside a word.
const OLD_LIMITS = new Set([180, 240, 500, 700]);

export function wasCut(text: string): boolean {
  return OLD_LIMITS.has(text.length) && !/[.!?…)"'\]]$/.test(text);
}

/** The lost words aren't stored, so an old cut ends on a whole word with an ellipsis until a rescan. */
export function mendCut(text: string): string {
  return wasCut(text) ? wholeWords(text) : text;
}
