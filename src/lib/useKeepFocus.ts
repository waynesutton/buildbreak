import { type RefObject, useEffect } from "react";

type Spot = { element: HTMLElement; text: string; record: string };

const recordTitle = (root: HTMLElement) => root.querySelector(".adm-detail h2")?.textContent ?? "";

/**
 * Saving disables a button, and confirm steps replace theirs. Browsers then drop keyboard focus
 * to the top of the page. This puts it back on the control, on the one that replaced it, or on
 * the record title when the screen moved to another record.
 */
export function useKeepFocus(rootRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let trail: Array<Spot> = [];
    let frame = 0;

    const onFocus = (event: FocusEvent) => {
      const element = event.target;
      if (!(element instanceof HTMLElement) || element === trail[0]?.element) return;
      trail = [{ element, text: element.textContent ?? "", record: recordTitle(root) }, ...trail].slice(0, 3);
    };
    // A click on empty space is a choice to leave. Don't pull focus back.
    const onPointer = () => { trail = []; };

    const check = () => {
      const [last] = trail;
      if (!last || (document.activeElement && document.activeElement !== document.body)) return;
      const usable = (element: HTMLElement) =>
        element.isConnected && !element.matches(":disabled") && element.getClientRects().length > 0;
      if (last.element.isConnected && last.element.matches(":disabled")) return;
      if (usable(last.element)) return last.element.focus({ preventScroll: true });
      const sameRecord = recordTitle(root) === last.record;
      const buttons = sameRecord ? [...root.querySelectorAll<HTMLElement>(".adm-btn")].filter(usable) : [];
      const twin = trail.flatMap((spot) => buttons.filter((button) => button.textContent === spot.text))[0];
      const title = [...root.querySelectorAll<HTMLElement>(".adm-detail h2")].find(usable);
      (twin ?? title ?? root.querySelector<HTMLElement>("#adm-main"))?.focus({ preventScroll: true });
    };
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      // Two frames: browsers clear focus from a disabled button when they next draw.
      frame = requestAnimationFrame(() => { frame = requestAnimationFrame(check); });
    });
    root.addEventListener("focusin", onFocus);
    document.addEventListener("pointerdown", onPointer, true);
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["disabled", "hidden"] });
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener("focusin", onFocus);
      document.removeEventListener("pointerdown", onPointer, true);
      observer.disconnect();
    };
  }, [rootRef]);
}
