import { useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { JoinDiscordLink } from "./Community";
import siteContent from "../data/site-content.json";

const PROMPT = siteContent.starterPrompt;
const SKILL_URL = "https://github.com/waynesutton/buildbreak/blob/main/skills/buildbreak/SKILL.md";

type CopyState = "idle" | "copied" | "manual";

/** Hero panel: the three steps to enter, with the prompt that installs the Build Break skill. */
export function StarterPrompt({ entryHeading }: { entryHeading: string }) {
  const [state, setState] = useState<CopyState>("idle");
  const promptRef = useRef<HTMLPreElement>(null);
  const resetTimer = useRef<number | undefined>(undefined);

  async function handleCopy() {
    let next: CopyState = "copied";
    try {
      await navigator.clipboard.writeText(PROMPT);
    } catch {
      // No clipboard access (insecure context or denied permission): select the text
      // so the builder can copy it with the keyboard instead of getting a dead button.
      const node = promptRef.current;
      if (node) {
        const range = document.createRange();
        range.selectNodeContents(node);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
      next = "manual";
    }
    setState(next);
    window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setState("idle"), next === "copied" ? 2000 : 6000);
  }

  return (
    <aside className="enter-card" aria-label="How to enter Build Break">
      <h2 className="enter-title">How to enter</h2>

      <ol className="enter-steps">
        <li className="enter-step">
          <span className="enter-number" aria-hidden="true">1</span>
          <h3 className="enter-heading">Set up your repo</h3>
          <p className="enter-text">
            Paste one prompt into your coding agent. It installs the{" "}
            <a href={SKILL_URL} className="enter-link" target="_blank" rel="noreferrer">
              Build Break skill
            </a>
            .
          </p>
          <div className="enter-action">
            <button type="button" className="enter-copy" onClick={handleCopy}>
              <span>
                <span className="enter-caret" aria-hidden="true">&gt;</span>
                {state === "copied" ? "Copied. Paste it into your agent" : "Copy the setup prompt"}
              </span>
              {state === "copied" ? (
                <Check size={18} aria-hidden="true" />
              ) : (
                <Copy size={18} aria-hidden="true" />
              )}
            </button>
            {/* Off screen, so a failed clipboard call can still select the text for Cmd+C. */}
            <pre ref={promptRef} className="enter-prompt" aria-hidden="true">
              {PROMPT}
            </pre>
            <p className="enter-status" role="status" aria-live="polite">
              {state === "copied" ? <span className="enter-sr">Prompt copied.</span> : null}
              {state === "manual" ? "Prompt selected. Press Cmd+C or Ctrl+C to copy." : null}
            </p>
          </div>
        </li>

        <li className="enter-step">
          <span className="enter-number" aria-hidden="true">2</span>
          <h3 className="enter-heading">Build with the stack</h3>
          <p className="enter-text">
            Use Convex and at least one partner. Public GitHub repo, live URL.
          </p>
        </li>

        <li className="enter-step">
          <span className="enter-number" aria-hidden="true">3</span>
          <h3 className="enter-heading">{entryHeading}</h3>
          <p className="enter-text">One app per person or team each week.</p>
          <div className="enter-action">
            <a href="/submit" className="enter-submit">
              Submit your app
            </a>
          </div>
        </li>
      </ol>

      <div className="enter-community">
        <p>Meet other builders in the hackathon channel.</p>
        <JoinDiscordLink />
      </div>
    </aside>
  );
}
