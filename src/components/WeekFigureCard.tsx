import { useId, type CSSProperties, type ReactNode } from "react";
import type { WeekState } from "../lib/weekState";

// Inkworks 1 figure: an isometric toon box with ink outlines on a grid-paper tile.
// The week cards use the small tile; the prize sheet draws the same box larger with
// a JS-driven lid angle. The live bob and spark pulse are CSS so reduced motion can
// freeze them without timers.

type Vec3 = [number, number, number];
type Vec2 = [number, number];
type Box = [number, number, number, number, number, number];

const PAPER = {
  paper: "#f8f9fb",
  ink: "#161b26",
  ink2: "#4a5263",
  rule: "#cfd6e0",
  grid: "rgba(70,110,160,0.14)",
  alloy: "#eef1f5",
  steel: "#c3ccd8",
  dark: "#a4afbe",
  red: "#e5482f",
  ochre: "#d98e04",
};

const VIEW: Vec3 = [1, 1, 1.2];
const LIGHT: Vec3 = [0.315, 0.495, 0.81];
const HINGE_Z = 18;
const BODY: Box = [0, 0, 0, 40, 30, 18];
const LID: Box = [0, 0, 18, 40, 30, 23];
const INNER: Box = [15, 9, 18, 25, 19, 26];
const MONO = "var(--font-mono, ui-monospace, Menlo, monospace)";
export const LID_ANGLE: Record<WeekState, number> = { locked: 0, live: 1.0, past: 1.3 };
const STATUS: Record<WeekState, string> = { locked: "locked", live: "running", past: "done" };

type Palette = typeof PAPER;

const BLUEPRINT: Palette = {
  paper: "#14142e",
  ink: "#ececf4",
  ink2: "#8a8ab0",
  rule: "rgba(100,100,142,0.34)",
  grid: "rgba(120,140,230,0.10)",
  alloy: "#2b2b5c",
  steel: "#1f1f48",
  dark: "#16163a",
  red: "#e5482f",
  ochre: "#d98e04",
};

// The tile is 84 tall so the open lid and the box base both fit inside it.
const CARD_FRAME: Frame = { w: 132, h: 84, origin: [66, 49, 0.78] };

export interface Frame {
  w: number;
  h: number;
  origin: Vec3;
}

const FACES: Array<[number[], Vec3]> = [
  [[4, 5, 7, 6], [0, 0, 1]],
  [[1, 3, 7, 5], [1, 0, 0]],
  [[2, 3, 7, 6], [0, 1, 0]],
  [[0, 2, 6, 4], [-1, 0, 0]],
  [[0, 1, 5, 4], [0, -1, 0]],
  [[0, 1, 3, 2], [0, 0, -1]],
];

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const identity = (p: Vec3) => p;

function corners(b: Box): Array<Vec3> {
  const v: Array<Vec3> = [];
  for (let n = 0; n < 8; n++) v.push([n & 1 ? b[3] : b[0], n & 2 ? b[4] : b[1], n & 4 ? b[5] : b[2]]);
  return v;
}

function pathD(pts: Array<Vec2>, close = true): string {
  return "M" + pts.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join("L") + (close ? "Z" : "");
}

function gridPath(w: number, h: number): string {
  let g = "";
  for (let x = 10; x < w; x += 10) g += `M${x} 0V${h}`;
  for (let y = 10; y < h; y += 10) g += `M0 ${y}H${w}`;
  return g;
}

interface InkBoxProps {
  state: WeekState;
  // Accessible name only. It must never carry a prize name, since locked weeks stay secret.
  label: string;
  frame?: Frame;
  // Overrides the resting lid angle (radians) for the opening animation on the prize sheet.
  lidAngle?: number;
  showStatus?: boolean;
  showBalloon?: boolean;
  className?: string;
  tone?: "paper" | "blueprint";
}

export function InkBox({
  state,
  label,
  frame = CARD_FRAME,
  lidAngle,
  showStatus = true,
  showBalloon = true,
  className = "ink-figure",
  tone = "paper",
}: InkBoxProps) {
  const INK = tone === "blueprint" ? BLUEPRINT : PAPER;
  const clipId = `ink-clip-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const { w: W, h: H, origin } = frame;
  const project = (p: Vec3): Vec2 => [
    origin[0] + (p[0] - p[1]) * 0.866 * origin[2],
    origin[1] + (p[0] + p[1]) * 0.5 * origin[2] - p[2] * origin[2],
  ];
  const th = lidAngle ?? LID_ANGLE[state];
  const open = th > 0.01;
  const showInner = state === "live" && th > 0.5;
  const c = Math.cos(th);
  const s = Math.sin(th);
  const rotateLid = (p: Vec3): Vec3 => [p[0], p[1] * c - (p[2] - HINGE_Z) * s, HINGE_Z + p[1] * s + (p[2] - HINGE_Z) * c];
  const rotateNormal = (n: Vec3): Vec3 => [n[0], n[1] * c - n[2] * s, n[1] * s + n[2] * c];

  const solidBox = (b: Box, tf: (p: Vec3) => Vec3, tn: (n: Vec3) => Vec3, key: string): Array<ReactNode> => {
    const v = corners(b).map(tf);
    return FACES.map(([ix, normal]) => ({ ix, n: tn(normal) }))
      .filter((f) => dot(f.n, VIEW) > 0.02)
      .map((f) => ({ ...f, depth: dot([0, 1, 2].map((a) => f.ix.reduce((sum, q) => sum + v[q][a], 0) / 4) as Vec3, VIEW) }))
      .sort((a, b2) => a.depth - b2.depth)
      .map((f, i) => {
        const light = dot(f.n, LIGHT);
        const fill = light > 0.65 ? INK.alloy : light > 0.4 ? INK.steel : INK.dark;
        return (
          <path key={`${key}-${i}`} d={pathD(f.ix.map((q) => project(v[q])))} fill={fill} stroke={INK.ink} strokeWidth={1} strokeLinejoin="round" />
        );
      });
  };

  const pocket = ([[5, 5, 18], [35, 5, 18], [35, 25, 18], [5, 25, 18]] as Array<Vec3>).map(project);
  const hinge = project([40, 0, 18]);
  const pivot = project([20, 0, HINGE_Z]);
  const anchor = open ? project(rotateLid([20, 22, 23])) : project([20, 15, 23]);
  const sparkAt = project([20, 14, 29]);
  const sparkR = 5 * (origin[2] / 0.78);

  // Padlock sits on the front face of the closed box.
  const lockY = BODY[4];
  const lockX = (BODY[0] + BODY[3]) / 2;
  const lockBody = ([[lockX - 4, lockY, 4], [lockX + 4, lockY, 4], [lockX + 4, lockY, 10], [lockX - 4, lockY, 10]] as Array<Vec3>).map(project);
  const shackle = ([[lockX - 2.6, lockY, 10], [lockX - 2.6, lockY, 12.6], [lockX, lockY, 14], [lockX + 2.6, lockY, 12.6], [lockX + 2.6, lockY, 10]] as Array<Vec3>).map(project);
  const keyhole = project([lockX, lockY, 7]);

  return (
    <svg className={className} data-state={state} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} focusable="false">
      <defs>
        <clipPath id={clipId}>
          <rect x={0.5} y={0.5} width={W - 1} height={H - 1} rx={8} />
        </clipPath>
      </defs>
      <rect x={0.5} y={0.5} width={W - 1} height={H - 1} rx={8} fill={INK.paper} />
      <g clipPath={`url(#${clipId})`}>
        <path d={gridPath(W, H)} fill="none" stroke={INK.grid} strokeWidth={0.6} />
        <rect x={3.5} y={3.5} width={W - 7} height={H - 7} rx={5.5} fill="none" stroke={INK.rule} strokeWidth={0.6} opacity={0.7} />
        {showStatus && (
          <text x={8} y={13} fill={INK.ink2} fontSize={7.5} fontFamily={MONO}>
            {STATUS[state]}
          </text>
        )}

        {solidBox(BODY, identity, identity, "body")}
        {open && <path d={pathD(pocket)} fill={INK.dark} stroke={INK.ink} strokeWidth={0.9} strokeLinejoin="round" />}
        <g className="ink-lid" style={{ transformOrigin: `${pivot[0]}px ${pivot[1]}px` } as CSSProperties}>
          {solidBox(LID, rotateLid, rotateNormal, "lid")}
        </g>
        {showInner && solidBox(INNER, identity, identity, "inner")}
        {showInner && (
          <g className="ink-spark" style={{ transformOrigin: `${sparkAt[0]}px ${sparkAt[1] - 1}px` } as CSSProperties}>
            {Array.from({ length: 8 }, (_, k) => {
              const a = (k * Math.PI) / 4;
              const cx = sparkAt[0];
              const cy = sparkAt[1] - 1;
              return (
                <line key={k} x1={cx + Math.cos(a) * sparkR * 0.35} y1={cy + Math.sin(a) * sparkR * 0.35} x2={cx + Math.cos(a) * sparkR} y2={cy + Math.sin(a) * sparkR} stroke={INK.red} strokeWidth={1.1} strokeLinecap="round" />
              );
            })}
            <circle cx={sparkAt[0]} cy={sparkAt[1] - 1} r={sparkR * 0.3} fill={INK.ochre} stroke={INK.red} strokeWidth={0.8} />
          </g>
        )}
        {!open && (
          <g>
            <path d={pathD(shackle, false)} fill="none" stroke={INK.ink} strokeWidth={1.3} strokeLinecap="round" />
            <path d={pathD(lockBody)} fill={INK.steel} stroke={INK.ink} strokeWidth={1} strokeLinejoin="round" />
            <circle cx={keyhole[0]} cy={keyhole[1]} r={0.9} fill={INK.ink} />
          </g>
        )}

        <line x1={hinge[0] - 2} y1={hinge[1] - 2} x2={hinge[0] + 2} y2={hinge[1] + 2} stroke={INK.red} strokeWidth={1.4} strokeLinecap="round" />
        {showBalloon && (
          <>
            <line x1={14} y1={26} x2={anchor[0]} y2={anchor[1]} stroke={INK.ink} strokeWidth={0.8} />
            <circle cx={14} cy={26} r={6} fill={INK.paper} stroke={INK.ink} strokeWidth={1} />
            <text x={14} y={28.6} fill={INK.ink} fontSize={7.5} textAnchor="middle" fontFamily={MONO}>
              1
            </text>
          </>
        )}
      </g>
      {/* Border drawn last so the clipped drawing reads as sitting inside the tile. */}
      <rect x={0.5} y={0.5} width={W - 1} height={H - 1} rx={8} fill="none" stroke={INK.rule} strokeWidth={1} />
    </svg>
  );
}

export function WeekFigureCard({ state, label, lidAngle }: { state: WeekState; label: string; lidAngle?: number }) {
  return <InkBox state={state} label={label} lidAngle={lidAngle} />;
}
