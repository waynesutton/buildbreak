import { makeFunctionReference } from "convex/server";

// Typed function references work cleanly both before and after `npx convex dev` codegen.
export type SubmitSignupArgs = {
  name: string;
  email: string;
  twitterHandle: string;
  notifyUpdates: boolean;
  partnerOptIn: boolean;
};

export type SubmitSignupResult = {
  status: "created" | "updated";
  id: string;
  twitterHandle: string;
};

export const submitSignupRef = makeFunctionReference<
  "mutation",
  SubmitSignupArgs,
  SubmitSignupResult
>("signups:submitSignup");

export const getSignupCountRef = makeFunctionReference<
  "query",
  Record<string, never>,
  number
>("signups:getSignupCount");

/**
 * Resolve the Convex deployment URL from VITE_CONVEX_URL or from a .convex.site host.
 */
export function resolveConvexUrl(): string | null {
  const fromEnv = import.meta.env.VITE_CONVEX_URL?.trim();
  if (fromEnv) {
    return fromEnv;
  }
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host.endsWith(".convex.site")) {
      return `https://${host.replace(/\.convex\.site$/, ".convex.cloud")}`;
    }
  }
  return null;
}
