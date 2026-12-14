import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { ConvexReactClient } from "convex/react";
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { App } from "./App";
import { authApi, resolveConvexUrl } from "./lib/convexApi";
import "./styles/tokens.css";

// Preserve old bookmarks without reloading the app or matching /brand/* downloads.
const path = window.location.pathname.replace(/\/$/, "");
if (path === "/design" || path === "/taste/build-break" || path === "/taste/build-break/index.html") {
  history.replaceState(history.state, "", `/brand${location.search}${location.hash}`);
}
const isDesignGuide = /^\/brand\/?$/.test(window.location.pathname);
const DesignGuide = lazy(() => import("./components/DesignGuide"));
if (isDesignGuide) {
  document.title = "Build Break | Brand and design guide";
  document.querySelector('meta[name="robots"]')?.setAttribute("content", "noindex, nofollow");
  document.querySelector('link[rel="canonical"]')?.remove();
}

const convexUrl = isDesignGuide ? null : resolveConvexUrl();
const convexClient = convexUrl ? new ConvexReactClient(convexUrl) : null;

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Missing #root mount element.");
}

createRoot(rootElement).render(
  <StrictMode>
    {isDesignGuide ? (
      <Suspense fallback={<p role="status">Loading design guide…</p>}>
        <DesignGuide />
      </Suspense>
    ) : convexClient ? (
      <ConvexAuthProvider client={convexClient} api={authApi}>
        <App convexConnected={true} />
      </ConvexAuthProvider>
    ) : (
      <App convexConnected={false} />
    )}
  </StrictMode>,
);
