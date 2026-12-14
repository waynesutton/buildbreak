import { useEffect, useRef, useState } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { useOauth, useSignInWithGithub } from "@convex-dev/auth/methods/github/react";
import { useSignInWithGoogle } from "@convex-dev/auth/methods/google/react";
import { githubSignInApi, googleSignInApi, meRef } from "../lib/convexApi";

// "submit" is the chooser a signed-out builder gets from the Submit button.
type ChooserMode = "login" | "signup" | "submit";

const CHOOSER_TITLE: Record<ChooserMode, string> = {
  login: "Log in to Build Break",
  signup: "Sign up for Build Break",
  submit: "Log in or sign up to submit",
};

interface AuthBarProps {
  // Opens the provider chooser on first render, used by the /login redirect.
  openChooser?: boolean;
}

function flowErrorMessage(code: "ACCESS_DENIED" | "EXPIRED" | "INVALID_FLOW" | "OTHER_ERROR"): string {
  switch (code) {
    case "ACCESS_DENIED":
      return "Sign-in was cancelled.";
    case "EXPIRED":
      return "That sign-in took too long. Try again.";
    case "INVALID_FLOW":
      return "This sign-in can't be completed here. Try again.";
    case "OTHER_ERROR":
      return "Something went wrong during sign-in. Try again.";
  }
}

/**
 * Log in and Sign up buttons, the GitHub and Google chooser, and the signed-in state.
 * Only render this inside ConvexAuthProvider.
 */
export function AuthBar({ openChooser = false }: AuthBarProps) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const { signOut } = useAuthActions();
  const { signIn: signInWithGithub } = useSignInWithGithub(githubSignInApi);
  const { signIn: signInWithGoogle } = useSignInWithGoogle(googleSignInApi);
  const { flowError } = useOauth();
  const me = useQuery(meRef, isAuthenticated ? {} : "skip");

  const dialogRef = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<ChooserMode>("login");
  const [startError, setStartError] = useState<string | null>(null);
  const [starting, setStarting] = useState<"github" | "google" | null>(null);

  function open(next: ChooserMode) {
    setMode(next);
    setStartError(null);
    dialogRef.current?.showModal();
  }

  useEffect(() => {
    if (openChooser && !isLoading && !isAuthenticated) {
      dialogRef.current?.showModal();
    }
  }, [openChooser, isLoading, isAuthenticated]);

  async function start(provider: "github" | "google") {
    setStartError(null);
    setStarting(provider);
    // Return to the page the builder is on, minus any ?login=1 flag.
    // From the Submit button, land on the form they asked for.
    const redirectTo =
      window.location.origin + (mode === "submit" ? "/submit" : window.location.pathname);
    const result =
      provider === "github"
        ? await signInWithGithub({ redirectTo })
        : await signInWithGoogle({ redirectTo });
    if (result.status === "redirect") return;
    console.error("Sign-in failed to start:", result.userError);
    setStarting(null);
    setStartError("Couldn't start sign-in. Try again.");
  }

  if (isLoading) {
    return (
      <div className="auth-bar" aria-live="polite">
        <span className="auth-muted">signing in...</span>
      </div>
    );
  }

  if (isAuthenticated) {
    return (
      <div className="auth-bar">
        <span className="auth-user">
          <img
            className="auth-avatar"
            src={me?.avatarUrl ?? "/favicon.svg"}
            alt=""
            width={22}
            height={22}
            referrerPolicy="no-referrer"
          />
          <span className="auth-name">{me?.name ?? "..."}</span>
        </span>
        {me?.isAdmin ? (
          <a className="auth-button auth-button-admin" href="/admin">
            Admin
          </a>
        ) : null}
        <a className="auth-button auth-button-primary" href="/submit">
          Submit
        </a>
        <a className="auth-button" href="/profile">
          Profile
        </a>
        <button type="button" className="auth-button" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
    );
  }

  return (
    <div className="auth-bar">
      {flowError !== null ? (
        <span className="auth-error" role="alert">
          {flowErrorMessage(flowError.error)}
        </span>
      ) : null}
      <button
        type="button"
        className="auth-button auth-button-primary"
        onClick={() => open("submit")}
      >
        Submit
      </button>
      <button type="button" className="auth-button" onClick={() => open("login")}>
        Log in
      </button>
      <button type="button" className="auth-button" onClick={() => open("signup")}>
        Sign up
      </button>

      <dialog
        ref={dialogRef}
        className="auth-dialog"
        aria-labelledby="auth-dialog-title"
        onClick={(e) => {
          // A click on the backdrop lands on the dialog element itself.
          if (e.target === dialogRef.current) dialogRef.current?.close();
        }}
      >
        <div className="auth-dialog-body">
          <h2 id="auth-dialog-title" className="auth-dialog-title">
            {CHOOSER_TITLE[mode]}
          </h2>
          <p className="auth-dialog-copy">
            {mode === "submit"
              ? "You need an account to submit your app. Use GitHub or Google and you'll land on the submit form."
              : "Use GitHub or Google. You need an account to submit to the gallery."}
          </p>
          <button
            type="button"
            className="submit-button"
            disabled={starting !== null}
            onClick={() => void start("github")}
          >
            {starting === "github" ? "Opening GitHub..." : "Continue with GitHub"}
          </button>
          <button
            type="button"
            className="submit-button auth-provider-alt"
            disabled={starting !== null}
            onClick={() => void start("google")}
          >
            {starting === "google" ? "Opening Google..." : "Continue with Google"}
          </button>
          {startError !== null ? (
            <p className="form-error" role="alert">
              {startError}
            </p>
          ) : null}
          <p className="auth-dialog-legal">
            By continuing you agree to Convex's{" "}
            <a href="https://www.convex.dev/legal/tos" target="_blank" rel="noreferrer">
              terms
            </a>{" "}
            and{" "}
            <a href="https://www.convex.dev/legal/privacy" target="_blank" rel="noreferrer">
              privacy policy
            </a>
            .
          </p>
          <button
            type="button"
            className="auth-dialog-close"
            onClick={() => dialogRef.current?.close()}
          >
            Close
          </button>
        </div>
      </dialog>
    </div>
  );
}
