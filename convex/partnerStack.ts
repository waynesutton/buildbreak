import siteContent from "../src/data/site-content.json";

// The partner list on the homepage is the source of truth, so a newly announced partner
// shows up in the submit form and passes validation without a second edit here.
export const STACK_IDS: ReadonlyArray<string> = siteContent.partners.map((p) => p.id);

/** Known ids only, no repeats, in homepage order so every card lists them the same way. */
export function cleanStack(ids: ReadonlyArray<string> | undefined): Array<string> {
  const picked = new Set(ids ?? []);
  return STACK_IDS.filter((id) => picked.has(id));
}
