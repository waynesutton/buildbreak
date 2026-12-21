import { useCallback, useEffect, useState } from "react";

export type AdminView = "submissions" | "winners" | "prizes" | "email" | "stats" | "users";

const VIEWS: ReadonlyArray<string> = ["submissions", "winners", "prizes", "email", "stats", "users"];

// Submissions tabs: the review queue, or a ranking by one kind of judge.
export type AdminRank = "ai" | "judges" | null;

export type AdminLocation = { view: AdminView; week: string | null; rank: AdminRank; item: string | null };

function read(): AdminLocation {
  const params = new URLSearchParams(window.location.search);
  const view = params.get("view");
  const rank = params.get("rank");
  return {
    view: view !== null && VIEWS.includes(view) ? (view as AdminView) : "submissions",
    week: params.get("week"),
    rank: rank === "ai" || rank === "judges" ? rank : null,
    item: params.get("item"),
  };
}

/** Keeps the section, week and open record in the URL so links and Back work. */
export function useAdminLocation() {
  const [location, setLocation] = useState(read);

  useEffect(() => {
    const onPop = () => setLocation(read());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const go = useCallback((patch: Partial<AdminLocation>) => {
    const current = read();
    // A new section, week or ranking starts without an open record.
    const moved =
      (patch.view !== undefined && patch.view !== current.view) ||
      (patch.week !== undefined && patch.week !== current.week) ||
      (patch.rank !== undefined && patch.rank !== current.rank);
    const next = { ...current, ...(moved ? { item: null } : {}), ...patch };
    const params = new URLSearchParams();
    if (next.view !== "submissions") params.set("view", next.view);
    if (next.week && next.view === "submissions") params.set("week", next.week);
    if (next.rank && next.view === "submissions") params.set("rank", next.rank);
    if (next.item) params.set("item", next.item);
    const search = params.toString();
    const url = window.location.pathname + (search ? "?" + search : "");
    // Stepping between records replaces the entry, so Back leaves the list in one press.
    if (moved || (!current.item && next.item)) window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
    setLocation(next);
  }, []);

  return [location, go] as const;
}
