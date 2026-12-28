import { useMemo, useState, useSyncExternalStore } from "react";
import {
  draftText,
  parseDraft,
  readDraft,
  subscribeToDrafts,
  type SubmissionDraft,
  writeDraft,
} from "../lib/submissionDraft";

/** This browser's unsubmitted entry for one account. */
export function useSubmissionDraft(account: string | null): SubmissionDraft | null {
  const raw = useSyncExternalStore(subscribeToDrafts, () => (account === null ? null : readDraft(account)));
  return useMemo(() => parseDraft(raw), [raw]);
}

interface ClosedDraftProps {
  account: string;
  draft: SubmissionDraft;
  stackNames: ReadonlyArray<string>;
  weekLabel: string;
  // The next week with a form to put the draft in, or null after the last one.
  nextWeekLabel: string | null;
}

/** Shown once a week closes on text that was never submitted. */
export function ClosedDraft({ account, draft, stackNames, weekLabel, nextWeekLabel }: ClosedDraftProps) {
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const text = draftText(draft, stackNames);
  const isEdit = draft.basedOn !== null;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  }

  return (
    <section className="closed-draft" aria-labelledby="closed-draft-title">
      <h3 id="closed-draft-title">
        {isEdit ? "Your last edits weren’t submitted" : `Your app wasn’t submitted to ${weekLabel}`}
      </h3>
      <p>
        {isEdit
          ? `The version you saved before the deadline is still your ${weekLabel} entry. Your unsaved edits are below.`
          : nextWeekLabel
            ? `We kept what you typed in this browser. It’ll be in the form when ${nextWeekLabel} opens.`
            : "We kept what you typed in this browser."}
        {draft.hadImage && !isEdit && nextWeekLabel ? " You’ll need to add your image again." : ""}
      </p>
      <pre tabIndex={0} aria-label="What you typed">{text}</pre>
      <div className="closed-draft-actions">
        <button type="button" className="auth-button" onClick={() => void handleCopy()}>
          Copy text
        </button>
        <button
          type="button"
          className="auth-button"
          onClick={() => {
            if (window.confirm("Delete what you typed? You can't get it back.")) writeDraft(account, null);
          }}
        >
          Delete
        </button>
        <span role="status">
          {copy === "copied" ? "Copied." : copy === "failed" ? "Couldn’t copy. Select the text instead." : ""}
        </span>
      </div>
    </section>
  );
}
