import { FormEvent, useState } from "react";
import { Check } from "lucide-react";
import { useMutation, useQuery } from "convex/react";
import { getSignupCountRef, submitSignupRef } from "../lib/convexApi";

interface SignupFormProps {
  convexConnected: boolean;
}

interface SubmittedRecord {
  name: string;
  email: string;
  twitterHandle: string;
  partnerOptIn: boolean;
}

function normalizeLocalHandle(raw: string): string | null {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?(x|twitter)\.com\//i, "")
    .replace(/^@+/, "")
    .split(/[/?#]/)[0]
    .trim();
  if (!cleaned || !/^[A-Za-z0-9_]{1,15}$/.test(cleaned)) {
    return null;
  }
  return `@${cleaned}`;
}

// Separate connected wrapper so Convex hooks only run inside a live ConvexProvider.
export function SignupForm({ convexConnected }: SignupFormProps) {
  if (convexConnected) {
    return <ConnectedSignupForm />;
  }
  return <LocalPreviewSignupForm />;
}

function ConnectedSignupForm() {
  const submitSignup = useMutation(submitSignupRef);
  // Skip the count subscription while the builder badge is hidden.
  const signupCount = useQuery(getSignupCountRef, "skip");

  return (
    <SignupFormView
      signupCount={typeof signupCount === "number" ? signupCount : null}
      isPreviewMode={false}
      onSubmit={async (payload) => {
        const res = await submitSignup(payload);
        return {
          name: payload.name,
          email: payload.email,
          twitterHandle: res.twitterHandle,
          partnerOptIn: payload.partnerOptIn,
        };
      }}
    />
  );
}

function LocalPreviewSignupForm() {
  return (
    <SignupFormView
      signupCount={null}
      isPreviewMode={true}
      onSubmit={async (payload) => {
        const handle = normalizeLocalHandle(payload.twitterHandle);
        if (!handle) {
          throw new Error("Use a valid X handle (letters, numbers, underscore, up to 15 characters).");
        }
        return {
          name: payload.name,
          email: payload.email,
          twitterHandle: handle,
          partnerOptIn: payload.partnerOptIn,
        };
      }}
    />
  );
}

interface SignupFormViewProps {
  signupCount: number | null;
  isPreviewMode: boolean;
  onSubmit: (payload: {
    name: string;
    email: string;
    twitterHandle: string;
    notifyUpdates: boolean;
    partnerOptIn: boolean;
  }) => Promise<SubmittedRecord>;
}

function SignupFormView({ isPreviewMode, onSubmit }: SignupFormViewProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [twitterHandle, setTwitterHandle] = useState("");
  const [notifyUpdates, setNotifyUpdates] = useState(true);
  const [partnerOptIn, setPartnerOptIn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<SubmittedRecord | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedHandle = twitterHandle.trim();

    if (!trimmedName) {
      setError("Enter your name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (!normalizeLocalHandle(trimmedHandle)) {
      setError("Enter a valid X handle.");
      return;
    }
    if (!notifyUpdates) {
      setError("Check the notifications box so we can send you launch alerts.");
      return;
    }

    setSubmitting(true);
    try {
      const record = await onSubmit({
        name: trimmedName,
        email: trimmedEmail,
        twitterHandle: trimmedHandle,
        notifyUpdates,
        partnerOptIn,
      });
      setSubmitted(record);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not save your signup. Try again.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <aside className="signup-card" aria-label="Sign up for Build Break updates">
      <div className="signup-header">
        <h2 className="signup-title">Sign up for updates</h2>
        {/* {signupCount !== null && signupCount > 0 ? (
          <span className="signup-count">{signupCount} builders in</span>
        ) : null} */}
      </div>

      {submitted ? (
        <div className="signup-success" role="status" aria-live="polite">
          <span className="success-badge">** registered for Build Break</span>
          <h3 className="success-heading">Thanks. Get your tokens ready.</h3>
          <p className="success-detail">
            We will ping you when Week 1 unlocks on Monday, December 14 at 9:00 AM PT.
          </p>
          <div className="success-meta">
            <span>{submitted.name} ({submitted.twitterHandle})</span>
            <span>{submitted.email}</span>
          </div>
          {isPreviewMode ? (
            <p className="preview-hint">
              Local preview mode. Run npx convex dev to persist signups in Convex.
            </p>
          ) : null}
          <button
            type="button"
            className="success-reset"
            onClick={() => setSubmitted(null)}
          >
            Update details
          </button>
        </div>
      ) : (
        <form className="signup-form" onSubmit={handleSubmit} noValidate>
          <div className="field-group">
            <label className="field-label" htmlFor="bb-name">
              Name
            </label>
            <input
              id="bb-name"
              className="field-input"
              type="text"
              autoComplete="name"
              placeholder="Your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="bb-email">
              Email
            </label>
            <input
              id="bb-email"
              className="field-input"
              type="email"
              autoComplete="email"
              placeholder="you@domain.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="bb-handle">
              X / Twitter handle
            </label>
            <div className="field-input-wrap">
              <span className="field-prefix" aria-hidden="true">
                @
              </span>
              <input
                id="bb-handle"
                className="field-input has-prefix"
                type="text"
                autoComplete="username"
                placeholder="yourhandle"
                value={twitterHandle}
                onChange={(e) => setTwitterHandle(e.target.value.replace(/^@+/, ""))}
                required
              />
            </div>
          </div>

          <div className="checkbox-stack">
            <label className="checkbox-row">
              <input
                className="checkbox-native"
                type="checkbox"
                checked={notifyUpdates}
                onChange={(e) => setNotifyUpdates(e.target.checked)}
              />
              <span className={`checkbox-box ${notifyUpdates ? "checked" : ""}`} aria-hidden="true">
                {notifyUpdates ? <Check size={12} strokeWidth={3} /> : null}
              </span>
              <span className="checkbox-text">
                Notify me when Build Break and weekly challenges unlock
              </span>
            </label>

            <label className="checkbox-row">
              <input
                className="checkbox-native"
                type="checkbox"
                checked={partnerOptIn}
                onChange={(e) => setPartnerOptIn(e.target.checked)}
              />
              <span className={`checkbox-box ${partnerOptIn ? "checked" : ""}`} aria-hidden="true">
                {partnerOptIn ? <Check size={12} strokeWidth={3} /> : null}
              </span>
              <span className="checkbox-text">I am happy to hear from partners</span>
            </label>
          </div>

          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}

          <button type="submit" className="submit-button" disabled={submitting}>
            {submitting ? "Saving..." : "Notify me at launch _"}
          </button>

          {isPreviewMode ? (
            <p className="preview-hint">
              Connect Convex with npx convex dev to persist signups live.
            </p>
          ) : null}
        </form>
      )}
    </aside>
  );
}
