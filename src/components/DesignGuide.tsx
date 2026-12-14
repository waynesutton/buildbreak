import { useEffect, useState } from "react";
import guide from "../../DESIGN.md?raw";
import { SCHEDULE_WEEKS } from "../data/schedule";
import site from "../data/site-content.json";
import { ComponentCanvas } from "./ComponentCanvas";
import { WeekFigureCard } from "./WeekFigureCard";
import "../styles/design-guide.css";

// The guide uses section headings, paragraphs and bold labels. Render them as
// text, never as HTML, and leave the token frontmatter in the download.
const [overview, ...chapters] = guide
  .replace(/^---[\s\S]*?\r?\n---\r?\n/, "")
  .trim()
  .split(/^## /m)
  .filter(Boolean)
  .map((section) => {
    const [heading, ...paragraphs] = section.trim().split(/\r?\n\r?\n/);
    return { heading, paragraphs };
  });

function GuideText() {
  return (
    <div className="guide-reader" id="guide">
      <p>{overview.paragraphs.join(" ")}</p>
      <div className="guide-reader-actions">
        <details>
          <summary>Read the full design guide</summary>
          <article>
            {chapters.map(({ heading, paragraphs }) => (
              <div key={heading}>
                <h2>{heading}</h2>
                {paragraphs.map((paragraph) => (
                  <p key={paragraph}>
                    {paragraph.split("**").map((part, index) =>
                      index % 2 ? <b key={index}>{part}</b> : part
                    )}
                  </p>
                ))}
              </div>
            ))}
          </article>
        </details>
        <a href={`data:text/markdown;charset=utf-8,${encodeURIComponent(guide)}`} download="DESIGN.md">
          Download DESIGN.md
        </a>
      </div>
    </div>
  );
}

const artwork = [
  {
    name: "Luma cover",
    src: "/brand/build-break-luma.png",
    width: 1600,
    height: 1600,
    description: "Use the undated cover when Luma shows the date beside the image.",
    alt: "Build Break in green pixel letters under five groups of gold stars.",
  },
  {
    name: "Social square",
    src: "/brand/build-break-square.png",
    width: 1080,
    height: 1080,
    description: "The date and site address stay with the image when someone shares it.",
    alt: "Build Break, December 14 to January 15, buildbreak.sh.",
  },
  {
    name: "Widescreen",
    src: "/brand/build-break-wide.png",
    width: 1920,
    height: 1080,
    description: "Use the 16:9 artwork on a slide or video cover. Keep the open box in frame.",
    alt: "An open prize box beside Build Break, December 14 to January 15, buildbreak.sh.",
  },
  {
    name: "Open Graph",
    src: site.ogImage.path,
    width: site.ogImage.width,
    height: site.ogImage.height,
    description: "Use this crop for link previews. It keeps the full date and web address visible.",
    alt: "Build Break link preview with the open prize box, December 14 to January 15, buildbreak.sh.",
  },
];

const icons = [
  ["favicon.svg", "SVG"],
  ["favicon.ico", "ICO"],
  ["favicon-32x32.png", "32 px"],
  ["apple-touch-icon.png", "Apple 180 px"],
  ["icon-192.png", "192 px"],
  ["icon-512.png", "512 px"],
] as const;

const colorTokens = [
  "sky-void", "sky-surface", "sky-surface-hover", "sky-inset",
  "terminal-green", "terminal-green-hover", "terminal-echo-1", "terminal-echo-2",
  "star-gold", "star-gold-dim", "signal-error", "ink-on-green", "border-focus",
  "ink-primary", "ink-secondary", "ink-tertiary", "ink-muted",
];

const states = [
  ["locked", "Locked", "New prize announced"],
  ["live", "Live", "This week’s prize"],
  ["past", "Past", "Prize announced"],
] as const;

function EventImages({ selected, onSelect }: {
  selected: (typeof artwork)[number];
  onSelect: (image: (typeof artwork)[number]) => void;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  return (
    <section id="images">
      <h2>Event images</h2>
      <div className="guide-split">
        <div className="guide-preview">
          {failedSrc === selected.src ? (
            <p role="alert">Preview unavailable. Try the download link or choose another format.</p>
          ) : (
            <img key={selected.src} src={selected.src} alt={selected.alt}
              width={selected.width} height={selected.height} onError={() => setFailedSrc(selected.src)} />
          )}
        </div>
        <div className="guide-formats" role="group" aria-label="Image format">
          {artwork.map((image) => (
            <button key={image.src} type="button" aria-pressed={selected === image}
              onClick={() => { setFailedSrc(null); onSelect(image); }}>
              <strong>{image.name}</strong>
              <span>{image.width} × {image.height}</span>
            </button>
          ))}
          <p aria-live="polite">{selected.description}</p>
          <a className="submit-button" href={selected.src} download>
            Download {selected.name}
          </a>
        </div>
      </div>
    </section>
  );
}

function InterfaceExamples() {
  const [week, setWeek] = useState(SCHEDULE_WEEKS[0]);
  const [name, setName] = useState(site.siteName);
  const [includeDates, setIncludeDates] = useState(true);

  return (
    <section id="examples">
      <h2>Interface examples</h2>
      <p>Weekly prize boxes show their state in words and in the position of the lid.</p>
      <div className="guide-boxes">
        {states.map(([state, title, subtitle]) => (
          <div key={state}>
            <strong>{title}</strong>
            <WeekFigureCard state={state} label={`${title} prize box`} />
            <span>{subtitle}</span>
          </div>
        ))}
      </div>
      <div className="guide-split">
        <div>
          <h3>Week selector</h3>
          <div className="guide-weeks" role="group" aria-label="Example week">
            {SCHEDULE_WEEKS.map((item) => (
              <button key={item.id} type="button" aria-pressed={week.id === item.id}
                onClick={() => setWeek(item)}>
                {item.label}
              </button>
            ))}
          </div>
          <output>{week.stars} {week.dates}</output>
        </div>
        <div>
          <h3>Form controls</h3>
          <label htmlFor="guide-name">Event name</label>
          <input className="field-input" id="guide-name" value={name}
            onChange={(event) => setName(event.target.value)} />
          <label className="guide-check">
            <input type="checkbox" checked={includeDates}
              onChange={(event) => setIncludeDates(event.target.checked)} />
            Include dates
          </label>
          <output>{name.trim() ? name + (includeDates ? ` · ${site.dateRangeLabel}` : "") : "Enter an event name."}</output>
          <button type="button" onClick={() => { setName(site.siteName); setIncludeDates(true); }}>
            Reset example
          </button>
        </div>
      </div>
    </section>
  );
}

export default function DesignGuide() {
  const [image, setImage] = useState(artwork[0]);

  // The route loads after the browser's first attempt to follow the fragment.
  useEffect(() => {
    const id = location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  // Read the same properties the site paints, so labels stay in sync with the swatches.
  const [colors] = useState(() => {
    const styles = getComputedStyle(document.documentElement);
    return colorTokens.map((token) => ({
      token,
      value: styles.getPropertyValue(`--${token}`).trim(),
    }));
  });

  return (
    <main className="design-guide">
      <header>
        <h1>
          <img src="/favicon.svg" alt="" width="48" height="48" />
          <span>Build Break<br />Design guide</span>
        </h1>
        <nav aria-label="Design guide">
          <a href="#images">Event images</a>
          <a href="#marks">Wordmark and icons</a>
          <a href="#colors">Color and type</a>
          <a href="#examples">Interface examples</a>
          <a href="#canvas">Component canvas</a>
        </nav>
      </header>

      <GuideText />
      <EventImages selected={image} onSelect={setImage} />

      <section id="marks">
        <h2>Wordmark and icons</h2>
        <div className="guide-split">
          <div>
            <img className="guide-mark" src="/brand/build-break.svg" width="454" height="228" alt="Build Break" />
            <a href="/brand/build-break.svg" download>Download wordmark SVG</a>
          </div>
          <div>
            <p>Keep both green outlines on midnight. Use the initials for tabs, bookmarks and app icons.</p>
            <div className="guide-icons">
              {icons.map(([file, label]) => (
                <a key={file} href={`/${file}`} download aria-label={`Download ${label} icon`}>
                  <img src={`/${file}`} width="44" height="44" alt="" loading="lazy" />
                  {label}
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="colors">
        <h2>Color and type</h2>
        <div className="guide-swatches">
          {colors.map(({ token, value }) => (
            <div key={token}>
              <div style={{ backgroundColor: value }} />
              {token}<br /><span>{value}</span>
            </div>
          ))}
        </div>
        <div className="guide-split guide-type">
          <div>
            <h3>JetBrains Mono</h3>
            <b>Week 5 &nbsp; **</b>
            <p>Use bold for dates and actions. Tabular digits keep the timer still.</p>
          </div>
          <div>
            <h3>IBM Plex Sans</h3>
            <span>Build Break is a virtual build event.</span>
            <p>Use regular weight for descriptions. Give names more weight than company labels.</p>
          </div>
        </div>
        <p>Start with 4 px spacing. Use 4 px corners for controls and 6 px for panels. Leave the dark sky visible between groups.</p>
      </section>
      <InterfaceExamples />
      <ComponentCanvas colors={colors}>
        <fieldset className="canvas-sizes">
          <legend>Image size</legend>
          {artwork.map((item) => (
            <label key={item.src}>
              <input type="radio" name="format" checked={image === item}
                onChange={() => setImage(item)} />
              {item.name}
              <span>{item.width} × {item.height}</span>
            </label>
          ))}
        </fieldset>
        <a href="#images">Preview {image.name}</a>
      </ComponentCanvas>
    </main>
  );
}
