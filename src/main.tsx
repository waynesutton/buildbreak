import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { App } from "./App";
import { resolveConvexUrl } from "./lib/convexApi";
import "./styles/tokens.css";

const convexUrl = resolveConvexUrl();
const convexClient = convexUrl ? new ConvexReactClient(convexUrl) : null;

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Missing #root mount element.");
}

createRoot(rootElement).render(
  <StrictMode>
    {convexClient ? (
      <ConvexProvider client={convexClient}>
        <App convexConnected={true} />
      </ConvexProvider>
    ) : (
      <App convexConnected={false} />
    )}
  </StrictMode>,
);
