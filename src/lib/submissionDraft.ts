/** The text fields of the submit form. An image can't be kept, so a draft only notes there was one. */
export interface DraftFields {
  title: string;
  summary: string;
  demoUrl: string;
  repoUrl: string;
  videoUrl: string;
  xHandle: string;
  linkedinUrl: string;
  teammateName: string;
  teammate: string;
  teammateLinkedinUrl: string;
  teammateEmail: string;
  stack: Array<string>;
}

export interface SubmissionDraft {
  weekId: string;
  // When the submitted version being edited was last saved, or null for a first submission.
  basedOn: number | null;
  hadImage: boolean;
  fields: DraftFields;
}

const TEXT_FIELDS = [
  "title", "summary", "demoUrl", "repoUrl", "videoUrl", "xHandle", "linkedinUrl",
  "teammateName", "teammate", "teammateLinkedinUrl", "teammateEmail",
] as const;

// Storage can hold anything, including a draft from an older version of the form.
export function parseDraft(raw: string | null): SubmissionDraft | null {
  if (raw === null) return null;
  try {
    const draft = JSON.parse(raw) as SubmissionDraft;
    const ok =
      typeof draft.weekId === "string" &&
      (draft.basedOn === null || typeof draft.basedOn === "number") &&
      TEXT_FIELDS.every((key) => typeof draft.fields[key] === "string") &&
      Array.isArray(draft.fields.stack) &&
      draft.fields.stack.every((id) => typeof id === "string");
    return ok ? draft : null;
  } catch {
    return null;
  }
}

/**
 * The draft that belongs in a week's form, or on its closed page.
 * An app that was never submitted carries over to later weeks. An unsaved edit stays with
 * its own week, and is dropped once a newer version of that entry has been saved.
 */
export function draftForWeek(
  draft: SubmissionDraft | null,
  weekId: string,
  submissions: ReadonlyArray<{ weekId: string; updatedAt: number }>,
): SubmissionDraft | null {
  if (draft === null) return null;
  const savedAt = (id: string) => submissions.find((s) => s.weekId === id)?.updatedAt ?? null;
  if (savedAt(draft.weekId) !== draft.basedOn) return null;
  if (draft.weekId === weekId) return draft;
  return draft.basedOn === null && savedAt(weekId) === null ? draft : null;
}

/** Plain text for the Copy button. */
export function draftText({ fields }: SubmissionDraft, stackNames: ReadonlyArray<string>): string {
  const lines: Array<[string, string]> = [
    ["App name", fields.title],
    ["Summary", fields.summary],
    ["Live URL", fields.demoUrl],
    ["GitHub repo", fields.repoUrl],
    ["Demo video", fields.videoUrl],
    ["Built with", stackNames.join(", ")],
    ["X handle", fields.xHandle],
    ["LinkedIn", fields.linkedinUrl],
    ["Teammate", fields.teammateName],
    ["Teammate email", fields.teammateEmail],
    ["Teammate X handle", fields.teammate],
    ["Teammate LinkedIn", fields.teammateLinkedinUrl],
  ];
  return lines.filter(([, value]) => value.trim()).map(([label, value]) => `${label}: ${value.trim()}`).join("\n");
}

// Kept per account, so two builders sharing a browser never see each other's draft.
const storageKey = (account: string) => `bb_submission_draft_v1:${account}`;

// Private windows can refuse storage. Memory still carries a draft past the deadline there.
const memory = new Map<string, string | null>();
const listeners = new Set<() => void>();

export function subscribeToDrafts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function readDraft(account: string): string | null {
  if (memory.has(account)) return memory.get(account) ?? null;
  try {
    return window.localStorage.getItem(storageKey(account));
  } catch {
    return null;
  }
}

export function writeDraft(account: string, draft: SubmissionDraft | null) {
  const raw = draft && JSON.stringify(draft);
  try {
    if (raw === null) window.localStorage.removeItem(storageKey(account));
    else window.localStorage.setItem(storageKey(account), raw);
    memory.delete(account);
  } catch {
    memory.set(account, raw);
  }
  for (const listener of listeners) listener();
}
