// Deterministic ambient ASCII starfield echoing the Build Break banner night sky.
const STARS: Array<{ x: number; y: number; kind: "plus" | "dot" | "star"; dim?: boolean }> = [
  { x: 4, y: 8, kind: "plus" },
  { x: 11, y: 18, kind: "dot", dim: true },
  { x: 18, y: 5, kind: "dot" },
  { x: 29, y: 12, kind: "plus", dim: true },
  { x: 41, y: 7, kind: "dot", dim: true },
  { x: 52, y: 14, kind: "star", dim: true },
  { x: 64, y: 6, kind: "dot" },
  { x: 76, y: 11, kind: "plus", dim: true },
  { x: 88, y: 5, kind: "plus" },
  { x: 95, y: 16, kind: "dot" },
  { x: 6, y: 38, kind: "dot", dim: true },
  { x: 92, y: 34, kind: "star", dim: true },
  { x: 3, y: 64, kind: "plus", dim: true },
  { x: 96, y: 62, kind: "plus" },
  { x: 8, y: 86, kind: "star", dim: true },
  { x: 24, y: 94, kind: "dot", dim: true },
  { x: 49, y: 92, kind: "plus", dim: true },
  { x: 74, y: 95, kind: "dot" },
  { x: 91, y: 88, kind: "plus", dim: true },
];

export function Starfield() {
  return (
    <svg
      className="starfield-layer"
      viewBox="0 0 1000 700"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      {STARS.map((s, idx) => {
        const cx = s.x * 10;
        const cy = s.y * 7;
        const fill = s.dim ? "#393960" : "#64648E";

        if (s.kind === "dot") {
          return <rect key={idx} x={cx} y={cy} width="2" height="2" fill={fill} />;
        }
        if (s.kind === "plus") {
          return (
            <g key={idx} fill={fill}>
              <rect x={cx - 3} y={cy} width="7" height="1.5" />
              <rect x={cx - 0.25} y={cy - 2.75} width="1.5" height="7" />
            </g>
          );
        }
        return (
          <g key={idx} fill={fill}>
            <rect x={cx - 3} y={cy} width="7" height="1.2" />
            <rect x={cx} y={cy - 3} width="1.2" height="7" />
            <rect x={cx - 2} y={cy - 2} width="1.4" height="1.4" />
            <rect x={cx + 1.8} y={cy - 2} width="1.4" height="1.4" />
            <rect x={cx - 2} y={cy + 1.8} width="1.4" height="1.4" />
            <rect x={cx + 1.8} y={cy + 1.8} width="1.4" height="1.4" />
          </g>
        );
      })}
    </svg>
  );
}
