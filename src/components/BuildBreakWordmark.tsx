import { useMemo } from "react";

// Exact 16-row pixel-block glyph bitmaps matching the Build Break banner.
const GLYPHS: Record<string, Array<string>> = {
  B: [
    "###########..",
    "###########..",
    "###########..",
    "#############",
    "####.....####",
    "####.....####",
    "#############",
    "###########..",
    "###########..",
    "#############",
    "####.....####",
    "####.....####",
    "#############",
    "###########..",
    "###########..",
    "###########..",
  ],
  U: [
    "####......####",
    "####......####",
    "####......####",
    "####......####",
    "####......####",
    "####......####",
    "####......####",
    "####......####",
    "####......####",
    "####......####",
    "####......####",
    "####......####",
    "##############",
    ".############.",
    ".############.",
    ".############.",
  ],
  I: [
    "####",
    "####",
    "####",
    "####",
    "####",
    "####",
    "####",
    "####",
    "####",
    "####",
    "####",
    "####",
    "####",
    "####",
    "####",
    "####",
  ],
  L: [
    "####.........",
    "####.........",
    "####.........",
    "####.........",
    "####.........",
    "####.........",
    "####.........",
    "####.........",
    "####.........",
    "####.........",
    "####.........",
    "####.........",
    "#############",
    "#############",
    "#############",
    "#############",
  ],
  D: [
    "###########..",
    "###########..",
    "###########..",
    "#############",
    "####.....####",
    "####.....####",
    "####.....####",
    "####.....####",
    "####.....####",
    "####.....####",
    "####.....####",
    "####.....####",
    "#############",
    "###########..",
    "###########..",
    "###########..",
  ],
  R: [
    "###########..",
    "###########..",
    "###########..",
    "#############",
    "####.....####",
    "####.....####",
    "#############",
    "###########..",
    "###########..",
    "#############",
    "####.....####",
    "####.....####",
    "####.....####",
    "####.....####",
    "####.....####",
    "####.....####",
  ],
  E: [
    "#############",
    "#############",
    "#############",
    "#############",
    "####.........",
    "####.........",
    "##########...",
    "##########...",
    "##########...",
    "##########...",
    "####.........",
    "####.........",
    "#############",
    "#############",
    "#############",
    "#############",
  ],
  A: [
    "..#########..",
    "..#########..",
    "..#########..",
    "#############",
    "####.....####",
    "####.....####",
    "#############",
    "#############",
    "#############",
    "#############",
    "####.....####",
    "####.....####",
    "####.....####",
    "####.....####",
    "####.....####",
    "####.....####",
  ],
  K: [
    "####.....####",
    "####.....####",
    "####.....####",
    "####....#####",
    "####...####..",
    "####..####...",
    "#########....",
    "########.....",
    "########.....",
    "#########....",
    "####..####...",
    "####...####..",
    "####....#####",
    "####.....####",
    "####.....####",
    "####.....####",
  ],
};

interface RunRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

// Convert horizontal runs into merged rectangles; slightly overlap row height when filled to eliminate subpixel hairlines.
function buildWordRuns(word: string, startY: number, cell: number, gapCols: number): Array<RunRect> {
  const rects: Array<RunRect> = [];
  let cursorCol = 0;

  for (const ch of word) {
    const grid = GLYPHS[ch];
    if (!grid) continue;

    for (let r = 0; r < grid.length; r++) {
      const row = grid[r];
      let c = 0;
      while (c < row.length) {
        if (row[c] === "#") {
          const start = c;
          while (c < row.length && row[c] === "#") c++;
          rects.push({
            x: (cursorCol + start) * cell,
            y: startY + r * cell,
            w: (c - start) * cell,
            h: cell,
          });
        } else {
          c++;
        }
      }
    }
    cursorCol += grid[0].length + gapCols;
  }

  return rects;
}

export function BuildBreakWordmark() {
  const cell = 6;
  const gapCols = 2;
  const row2Y = 16 * cell + 20;

  const runs = useMemo(() => {
    const buildRuns = buildWordRuns("BUILD", 0, cell, gapCols);
    const breakRuns = buildWordRuns("BREAK", row2Y, cell, gapCols);
    return [...buildRuns, ...breakRuns];
  }, [row2Y]);

  const width = 73 * cell + 16;
  const height = row2Y + 16 * cell + 16;

  return (
    <div className="wordmark-wrap" aria-label="BUILD BREAK">
      <svg
        className="wordmark-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="BUILD BREAK"
      >
        {/* Echo 2: stroke outer perimeter first, then fill interior with #0F0F23 to hide internal seams */}
        <g transform="translate(10, 10)">
          <g fill="none" stroke="#085016" strokeWidth="3.2" strokeLinejoin="miter">
            {runs.map((r, i) => (
              <rect key={`e2s-${i}`} x={r.x} y={r.y} width={r.w} height={r.h} />
            ))}
          </g>
          <g fill="#0F0F23">
            {runs.map((r, i) => (
              <rect key={`e2f-${i}`} x={r.x} y={r.y} width={r.w} height={r.h + 0.4} />
            ))}
          </g>
        </g>

        {/* Echo 1: stroke outer perimeter first, then fill interior with #0F0F23 */}
        <g transform="translate(5, 5)">
          <g fill="none" stroke="#088018" strokeWidth="3.2" strokeLinejoin="miter">
            {runs.map((r, i) => (
              <rect key={`e1s-${i}`} x={r.x} y={r.y} width={r.w} height={r.h} />
            ))}
          </g>
          <g fill="#0F0F23">
            {runs.map((r, i) => (
              <rect key={`e1f-${i}`} x={r.x} y={r.y} width={r.w} height={r.h + 0.4} />
            ))}
          </g>
        </g>

        {/* Front solid neon terminal green glyphs */}
        <g fill="#00E000">
          {runs.map((r, i) => (
            <rect key={`fg-${i}`} x={r.x} y={r.y} width={r.w} height={r.h + 0.4} />
          ))}
        </g>
      </svg>
    </div>
  );
}
