import { useState } from "react";

interface Judge {
  // A company can announce a seat before naming its judge.
  name: string | null;
  // Independent judges have no company line.
  company?: string;
  xHandle?: string;
  photo?: string;
}

// An optional local roster lets us review portraits without shipping draft names.
const preview = import.meta.env.DEV
  ? import.meta.glob<Judge[]>("../data/judges-preview/roster.json", {
      eager: true,
      import: "default",
    })["../data/judges-preview/roster.json"]
  : undefined;

const colors = [
  "#98e9af", "#f9f964", "#b8bafa", "#aab6ff", "#ffc296", "#91d8fb",
  "#c7b0ff", "#8fe6ce", "#f4dc89", "#9ddcf6", "#ffaab0", "#b0c2ff",
];
const antennas = [
  "M8 1h2v4H8zM7 1h4v2H7z",
  "M3 2h2v2h2v2H4V4H3zM13 2h2v2h-1v2h-3V4h2z",
  "M4 1h2v3h6V1h2v5H4z",
  "M6 2h6v3H6z",
  "M10 1h4v1h-2v2h-2v1H8V3h2z",
  "M5 1h1v4H5zM12 1h1v4h-1zM4 1h3v2H4zM11 1h3v2h-3z",
];
const eyes = [
  "M5 8h2v3H5zM11 8h2v3h-2z",
  "M5 9h3v1H5zM10 9h3v1h-3z",
  "M7 8h4v3H7z",
  "M5 8h2v3H5zM11 9h3v1h-3z",
  "M5 8h2v2H5zM11 8h2v2h-2z",
];
const feet = [
  "M5 14h8v1h2v2h-4v-1H7v1H3v-2h2z",
  "M5 14h2v3H3v-1h2zM11 14h2v2h2v1h-4z",
  "M6 14h6v1h2v2H4v-2h2z",
];

function PixelBot({ index }: { index: number }) {
  return (
    <svg viewBox="0 0 18 18" aria-hidden="true" shapeRendering="crispEdges" fill={colors[index % colors.length]}>
      <path d={antennas[index % antennas.length]} />
      <path d={feet[index % feet.length]} />
      <path d="M4 4h10v1h1v2h2v5h-2v1h-2v1H5v-1H3v-1H1V7h2V5h1z" />
      <path fill="var(--sky-void)" d="M5 6h8v1h1v4h-1v1H5v-1H4V7h1z" />
      <path d={eyes[index % eyes.length]} />
      <path fill="white" opacity=".7" d="M4 5h4v1H4zM2 8h1v2H2z" />
    </svg>
  );
}

function OpenSeat() {
  return (
    <svg viewBox="0 0 18 18" aria-hidden="true" fill="var(--ink-tertiary)">
      <rect x="2" y="2" width="14" height="14" rx="2" fill="none" stroke="var(--ink-tertiary)" strokeWidth=".7" strokeDasharray="1.5 1.4" />
      <path d="M7 5h4v1h1v3h-2v1H8V8h2V7H8v1H6V6h1zM8 11h2v2H8z" />
    </svg>
  );
}

function Portrait({ photo, index }: { photo?: string; index: number }) {
  const [failedPhoto, setFailedPhoto] = useState<string>();
  if (!photo || photo === failedPhoto) return <PixelBot index={index} />;

  // The adjacent text already identifies the person.
  return (
    <img
      className="judge-photo"
      src={photo}
      alt=""
      width={44}
      height={44}
      loading="lazy"
      decoding="async"
      onError={() => setFailedPhoto(photo)}
    />
  );
}

export function Judges({ judges }: { judges: readonly Judge[] }) {
  const roster = judges.length ? judges : preview;
  if (!roster?.length) return null;

  return (
    <section className="judges-section" aria-labelledby="judges-title">
      <div className="partners-header">
        <h2 id="judges-title" className="partners-label">Judges</h2>
        {!judges.length && <small className="judges-preview">Local preview · Partner photos</small>}
      </div>
      <ul className="judges-grid">
        {roster.map(({ name, company, xHandle, photo }, index) => (
          <li key={`${company ?? ""}:${name}`} className="judge">
            {name === null ? <OpenSeat /> : <Portrait photo={photo} index={index} />}
            <div>
              <span className={name === null ? "judge-pending" : undefined}>
                {name ?? "To be announced"}
              </span>
              {name && xHandle && (
                <a
                  className="judge-handle"
                  href={`https://x.com/${xHandle}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`@${xHandle} on X (opens in a new tab)`}
                >
                  @{xHandle}
                </a>
              )}
              {company && <span className="judge-company">{company}</span>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
