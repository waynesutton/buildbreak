import { useSyncExternalStore } from "react";

// Same query as section 12 of admin.css. The second half is a phone held sideways.
export const PHONE = "(max-width: 860px), (max-width: 960px) and (max-height: 500px)";

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    () => window.matchMedia(query).matches,
  );
}
