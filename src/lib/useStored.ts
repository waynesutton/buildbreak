import { useState } from "react";

/** A setting for this browser. Private windows can refuse storage, so it falls back to memory. */
export function useStored(key: string, initial: string) {
  const [value, setValue] = useState(() => {
    try {
      return window.localStorage.getItem(key) ?? initial;
    } catch {
      return initial;
    }
  });
  return [
    value,
    (next: string) => {
      setValue(next);
      try {
        window.localStorage.setItem(key, next);
      } catch {
        // Keeps working for this visit.
      }
    },
  ] as const;
}
