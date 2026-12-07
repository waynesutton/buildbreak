import { useEffect, useRef } from "react";
import { useMutation } from "convex/react";
import { heartbeatRef, trackPageViewRef } from "./convexApi";
import { resolveCoarseGeo, type CoarseGeo } from "./geo";

const SESSION_KEY_STORAGE = "bb_tab_session_v1";
const HEARTBEAT_INTERVAL_MS = 30_000;

function getOrCreateTabSessionKey(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY_STORAGE);
    if (existing && existing.length >= 8) {
      return existing;
    }
    const fresh =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(SESSION_KEY_STORAGE, fresh);
    return fresh;
  } catch {
    return `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

function PageTrackerInner({ path }: { path: string }) {
  const trackPageView = useMutation(trackPageViewRef);
  const heartbeat = useMutation(heartbeatRef);
  const geoRef = useRef<CoarseGeo | null>(null);
  const lastTrackedPathRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const sessionKey = getOrCreateTabSessionKey();
    const referrer = typeof document !== "undefined" ? document.referrer || undefined : undefined;

    void resolveCoarseGeo().then((geo) => {
      if (cancelled) return;
      geoRef.current = geo;

      if (lastTrackedPathRef.current !== path) {
        lastTrackedPathRef.current = path;
        void trackPageView({
          sessionKey,
          path,
          referrer,
          country: geo.country,
          city: geo.city,
          lat: geo.lat,
          lon: geo.lon,
        }).catch(() => {
          // Non-blocking analytics should never disrupt the page.
        });
      }
    });

    const intervalId = window.setInterval(() => {
      if (document.hidden || !geoRef.current) return;
      void heartbeat({
        sessionKey,
        path,
        country: geoRef.current.country,
        city: geoRef.current.city,
        lat: geoRef.current.lat,
        lon: geoRef.current.lon,
      }).catch(() => {
        // Ignore transient offline errors during heartbeats.
      });
    }, HEARTBEAT_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [path, trackPageView, heartbeat]);

  return null;
}

export function PageTracker({
  convexConnected,
  path,
}: {
  convexConnected: boolean;
  path: string;
}) {
  if (!convexConnected) {
    return null;
  }
  return <PageTrackerInner path={path} />;
}
