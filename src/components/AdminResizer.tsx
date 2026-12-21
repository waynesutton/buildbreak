import { createContext, type PointerEvent, useContext, useEffect, useRef, useState } from "react";

// Widths in pixels. `rest` is what the pane beside it always keeps. admin.css holds the defaults
// and the same limits, so a narrower window never leaves a pane too big.
const PANES = {
  side: { min: 184, max: 340, rest: 640 },
  list: { min: 260, max: 640, rest: 380 },
  aside: { min: 250, max: 720, rest: 340 },
  preview: { min: 280, max: 900, rest: 340 },
  traffic: { min: 280, max: 640, rest: 480 },
  drawer: { min: 420, max: 1100, rest: 240 },
} as const;

export type Pane = keyof typeof PANES;
export type PaneSizes = Partial<Record<Pane, number>>;

const STEP = 16;
// The sidebar folds to icons when it's dragged below this.
const FOLD = 130;

const PaneContext = createContext<{ sizes: PaneSizes; resize: (pane: Pane, size: number | null) => void } | null>(null);
export const PaneSizeProvider = PaneContext.Provider;

export function readSizes(stored: string): PaneSizes {
  try {
    const saved = JSON.parse(stored) as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(PANES).flatMap((pane) => (typeof saved[pane] === "number" ? [[pane, saved[pane]]] : [])),
    );
  } catch {
    return {};
  }
}

/**
 * Drag handle on the edge of a pane. Arrow keys move it, Home and End go to the limits, and a
 * click or Enter steps through wider, narrowest and default, for anyone who can't drag.
 */
export function Resizer({ pane, label, at, folded = false, onFold }: {
  pane: Pane;
  label: string;
  // Where the resized pane is, seen from this handle.
  at: "before" | "after" | "around";
  folded?: boolean;
  onFold?: (folded: boolean) => void;
}) {
  const context = useContext(PaneContext);
  const handle = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; width: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [now, setNow] = useState(0);
  const { min, max, rest } = PANES[pane];

  const target = () => {
    const node = handle.current;
    return at === "before" ? node?.previousElementSibling : at === "after" ? node?.nextElementSibling : node?.parentElement;
  };
  const width = () => target()?.getBoundingClientRect().width ?? 0;
  const limit = () => {
    const room = at === "around" ? window.innerWidth : (handle.current?.parentElement?.clientWidth ?? 0);
    return Math.max(min, Math.min(max, room - rest));
  };

  useEffect(() => {
    const node = target();
    if (!node) return;
    const observer = new ResizeObserver(() => setNow(Math.round(width())));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  if (!context) throw new Error("Resizer needs PaneSizeProvider.");
  const { sizes, resize } = context;

  function set(size: number) {
    if (onFold) {
      onFold(size < FOLD);
      if (size < FOLD) return;
    }
    resize(pane, Math.round(Math.max(min, Math.min(limit(), size))));
  }

  function step() {
    const size = sizes[pane];
    if (folded) onFold?.(false);
    else if (size === undefined) set(width() * 1.35);
    else if (size > min) set(min);
    else resize(pane, null);
  }

  function onPointerMove(event: PointerEvent) {
    const from = drag.current;
    if (!from) return;
    const by = event.clientX - from.x;
    if (!from.moved && Math.abs(by) < 4) return;
    from.moved = true;
    set(from.width + (at === "before" ? by : -by));
  }

  return (
    <div
      ref={handle}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={now}
      aria-valuemin={onFold ? 56 : min}
      aria-valuemax={Math.max(now, max)}
      aria-valuetext={folded ? "Icons only" : `${now} pixels`}
      tabIndex={0}
      title="Drag to resize, or click to change the width"
      className={`adm-resizer adm-resizer-${pane}${dragging ? " adm-resizer-on" : ""}`}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, width: width(), moved: false };
        setDragging(true);
      }}
      onPointerMove={onPointerMove}
      onPointerUp={() => {
        if (drag.current && !drag.current.moved) step();
      }}
      onLostPointerCapture={() => {
        drag.current = null;
        setDragging(false);
      }}
      onKeyDown={(event) => {
        const grow = at === "before" ? "ArrowRight" : "ArrowLeft";
        const shrink = at === "before" ? "ArrowLeft" : "ArrowRight";
        const by = event.shiftKey ? STEP * 4 : STEP;
        if (event.key === grow) set(folded ? min : width() + by);
        else if (event.key === shrink) { if (!folded) set(Math.max(min, width() - by)); }
        else if (event.key === "Home") set(min);
        else if (event.key === "End") set(limit());
        else if (event.key === "Enter" || event.key === " ") step();
        else return;
        event.preventDefault();
      }}
    />
  );
}
