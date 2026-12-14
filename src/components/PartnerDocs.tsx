import { PARTNERS } from "../data/partners";
import { renderPartnerMark } from "./PartnerLogos";

// Shown bare, without protocol or trailing slash, so rows read like terminal output.
function shortUrl(url: string) {
  return url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
}

export function PartnerDocs() {
  return (
    <section className="docs-section" aria-labelledby="docs-heading">
      <div className="partners-header">
        <h2 id="docs-heading" className="partners-label">Docs</h2>
      </div>
      <p className="docs-sub">
        <span className="docs-prompt" aria-hidden="true">$</span> Docs for you.
      </p>

      <ul className="docs-table">
        {PARTNERS.map((partner) => (
          <li key={partner.id} className="docs-row">
            <span className="docs-logo" role="img" aria-label={partner.name}>
              {renderPartnerMark(partner)}
            </span>
            <a href={partner.docsUrl} target="_blank" rel="noreferrer" className="docs-link">
              <span className="docs-key">docs</span>
              <span className="docs-url">{shortUrl(partner.docsUrl)}</span>
            </a>
            <a href={partner.agentUrl} target="_blank" rel="noreferrer" className="docs-link">
              <span className="docs-key">agent</span>
              <span className="docs-url">{shortUrl(partner.agentUrl)}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
