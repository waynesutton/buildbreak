import { useRef, useState, type ReactNode } from "react";
import { GripVertical, Minus, Plus } from "lucide-react";
import { DATE_RANGE_LABEL } from "../data/schedule";
import { BuildBreakWordmark } from "./BuildBreakWordmark";
import "../styles/component-canvas.css";

const fonts = [
  { name: "JetBrains Mono", family: "var(--font-mono)", weights: ["Instructions", "Labels", "Live status", "Actions and dates"] },
  { name: "IBM Plex Sans", family: "var(--font-sans)", weights: ["Descriptions", "Section labels", "Names"] },
];

// Keep the specimens at their native sizes when the canvas is at 100%.
const scale = [
  ["Title", "Your projects", 24, 700],
  ["Timer", "08", 22, 700, "1"],
  ["Reveal", "Inside the box", 20, 700],
  ["Panel", "Prize details", 18, 700],
  ["Stars", "**", 16, 700, "1", ".08em"],
  ["Date", "Monday at nine", 15, 700, "normal", ".01em"],
  ["Name", "Project author", 15, 600, "1.4", "-.015em", "sans"],
  ["Copy", "Show what changed this week.", 14.5, 400, "1.55", "normal", "sans"],
  ["Form", "Project links", 14, 700, "normal", ".01em"],
  ["Action", "Save changes", 13, 700, "normal", ".02em"],
  ["Range", "Jan 11 to 15", 12.5, 500],
  ["Status", "Review pending", 12, 400],
  ["Subtitle", "Next release", 11.5, 400],
  ["Label", "Project name", 11, 500, "normal", ".02em"],
] as const;

function FontSamples() {
  return fonts.map(({ name, family, weights }) => (
    <div className="canvas-font" style={{ fontFamily: family }} key={name}>
      <b>Aa</b>
      <div>
        {name}
        <div>ABCDEFGHIJKLMNOPQRSTUVWXYZ<br />abcdefghijklmnopqrstuvwxyz 0123456789</div>
        {weights.map((role, index) => {
          const weight = 400 + index * 100;
          return <div key={role} style={{ fontWeight: weight }}>{weight} {role}</div>;
        })}
      </div>
    </div>
  ));
}

function TypeScale() {
  return scale.map(([role, text, size, weight, lineHeight, tracking, family]) => (
    <div className="canvas-type-row" key={role}>
      <span style={{
        fontFamily: family === "sans" ? "var(--font-sans)" : "var(--font-mono)",
        fontSize: size, fontWeight: weight, lineHeight: lineHeight ?? "normal", letterSpacing: tracking,
      }}>{text}</span>
      <small>{role} · {weight} · {size}px/{lineHeight ?? "normal"} · {tracking ?? "0"}</small>
    </div>
  ));
}

function ButtonSample({ state }: { state: string }) {
  const [selected, setSelected] = useState(false);
  return (
    <div className="canvas-action">
      <span>{state}</span>
      <button type="button" className="submit-button" data-example={state}
        disabled={state === "Busy"} aria-pressed={selected} onClick={() => setSelected(!selected)}>
        {state === "Busy" ? "Saving…" : selected ? "Selected" : "Select build"}
      </button>
    </div>
  );
}

function CursorSample() {
  const [paused, setPaused] = useState(false);
  return (
    <div className="canvas-motion">
      <span className="date-range">
        {DATE_RANGE_LABEL}
        <span className="terminal-cursor" aria-hidden="true" style={{ animation: paused ? "none" : undefined }} />
      </span>
      <button type="button" onClick={() => setPaused(!paused)}>
        {paused ? "Resume" : "Pause"}
      </button>
    </div>
  );
}

const names = {
  palette: "Palette",
  scale: "Type scale",
  fonts: "Fonts",
  signature: "Pixel lettering",
  actions: "Button states",
  application: "Export format",
  fields: "Text and consent",
  cursor: "Terminal cursor",
};
type Piece = keyof typeof names;
const initialOrder = Object.keys(names) as Piece[];
const storageKey = "build-break:brand:canvas-order";

function readOrder(): Piece[] {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (Array.isArray(saved) && saved.length === initialOrder.length &&
      initialOrder.every((id) => saved.includes(id))) return saved;
  } catch {
    // Private browsing can disable local storage.
  }
  return initialOrder;
}

interface CanvasProps {
  colors: Array<{ token: string; value: string }>;
  children: ReactNode;
}

export function ComponentCanvas({ colors, children }: CanvasProps) {
  const [order, setOrder] = useState(readOrder);
  const [zoom, setZoom] = useState(100);
  const [message, setMessage] = useState("");
  const viewport = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const pieces: Record<Piece, ReactNode> = {
    palette: (
      <div className="canvas-palette">
        {colors.map(({ token, value }) => (
          <div key={token}><i style={{ backgroundColor: value }} />{token} <span>{value}</span></div>
        ))}
      </div>
    ),
    fonts: <FontSamples />,
    scale: <TypeScale />,
    signature: <BuildBreakWordmark />,
    actions: ["Rest", "Hover", "Focus", "Busy"].map((state) => <ButtonSample key={state} state={state} />),
    fields: (
      <>
        <label>App title<input className="field-input" defaultValue="Build Break" /></label>
        <label className="guide-check"><input type="checkbox" defaultChecked />Show my build log</label>
      </>
    ),
    cursor: <CursorSample />,
    application: children,
  };

  function arrange(next: Piece[]) {
    setOrder(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Keep the layout for this visit even if storage is unavailable.
    }
  }

  function move(id: Piece, target: number) {
    if (!order[target] || order[target] === id) return;
    const next = order.filter((other) => other !== id);
    next.splice(target, 0, id);
    arrange(next);
    setMessage(`${names[id]} moved to position ${target + 1}.`);
  }

  function fit() {
    if (!board.current || !viewport.current) return;
    const ratio = viewport.current.clientHeight / board.current.offsetHeight;
    // At small zoom levels borders still occupy a whole device pixel.
    setZoom(Math.max(1, Math.min(100, Math.floor(ratio * 100) - 2)));
    viewport.current.scrollTo(0, 0);
  }

  async function copyName(id: Piece) {
    try {
      await navigator.clipboard.writeText(names[id]);
      setMessage(`Copied ${names[id]}.`);
    } catch {
      setMessage("Copy unavailable. Select the name to copy it manually.");
    }
  }

  return (
    <section id="canvas">
      <h2>Component canvas</h2>
      <div className="canvas-tools">
        <p>Drag a handle or use its arrow keys to reorder samples. Select a name to copy it.</p>
        <div role="group" aria-label="Canvas view">
          <button type="button" aria-label="Zoom out" disabled={zoom <= 25} onClick={() => setZoom(Math.max(25, zoom - 25))}>
            <Minus size={16} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Actual size" onClick={() => setZoom(100)}>{zoom}%</button>
          <button type="button" aria-label="Zoom in" disabled={zoom >= 200} onClick={() => setZoom(Math.min(200, zoom + 25))}>
            <Plus size={16} aria-hidden="true" />
          </button>
          <button type="button" onClick={fit}>Fit</button>
          <button type="button" onClick={() => {
            arrange(initialOrder);
            setZoom(100);
            viewport.current?.scrollTo(0, 0);
            setMessage("Canvas reset.");
          }}>Reset</button>
        </div>
      </div>
      <div className="canvas-feedback" role="status">{message}</div>
      <div ref={viewport} className="canvas-viewport" tabIndex={0} role="region" aria-label="Component samples">
        <div className="canvas-board" ref={board} style={{ zoom: zoom / 100 }}>
          {order.map((id, index) => (
            <div className="canvas-piece" key={id} data-piece={id}>
              <div className="canvas-caption">
                <button type="button" aria-label={`Copy ${names[id]} name`} onClick={() => void copyName(id)}>
                  {names[id]}
                </button>
                <button type="button" className="canvas-handle" aria-label={`Move ${names[id]}`}
                  onKeyDown={(event) => {
                    const direction = ["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 :
                      ["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : 0;
                    if (!direction) return;
                    event.preventDefault();
                    move(id, index + direction);
                  }}
                  onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
                  onPointerUp={(event) => {
                    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-piece]");
                    if (target) move(id, order.findIndex((key) => key === target.dataset.piece));
                  }}>
                  <GripVertical size={18} aria-hidden="true" />
                </button>
              </div>
              <div className="canvas-sample">{pieces[id]}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
