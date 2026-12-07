import { PARTNERS, TOTAL_PARTNER_SLOTS, type PartnerEntry } from "../data/partners";

// Official Treg two-square mark paired with loaded geometric sans wordmark.
function TregWhiteLogo() {
  return (
    <span className="partner-lockup" aria-hidden="true">
      <svg width="17" height="17" viewBox="0 0 290 290" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect width="140.5" height="140.5" rx="20" fill="#FFFFFF" />
        <rect x="149.5" y="149.5" width="140.5" height="140.5" rx="20" fill="#FFFFFF" />
      </svg>
      <span className="partner-lockup-wordmark partner-lockup-treg">treg</span>
    </span>
  );
}

// Official Photon angled three-bar mark paired with loaded clean wordmark.
function PhotonWhiteLogo() {
  return (
    <span className="partner-lockup partner-lockup-tight" aria-hidden="true">
      <svg width="17" height="20" viewBox="0 0 100 120" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
          d="M77 65.9H86.4C88.1 65.9 89.3 67.5 88.9 69L81.7 97.6C81.5 98.7 80.5 99.5 79.3 99.5H69.8C68.3 99.5 67.1 97.9 67.4 96.4L74.6 67.8C74.9 66.7 75.8 65.9 77 65.9ZM58 21.5H67.4C69.1 21.5 70.3 23.1 69.8 24.6L62.8 53.2C62.4 54.3 61.4 55.1 60.2 55.1H50.9C49.2 55.1 48 53.5 48.5 52L55.6 23.4C55.8 22.3 56.9 21.5 58 21.5ZM20.4 42.1H29.8C31.4 42.1 32.6 43.7 32.2 45.3L25.1 73.8C24.8 74.9 23.8 75.7 22.7 75.7H13.2C11.6 75.7 10.3 74.2 10.8 72.6L17.9 44.1C18.2 42.9 19.2 42.1 20.4 42.1Z"
          fill="#FFFFFF"
        />
      </svg>
      <span className="partner-lockup-wordmark partner-lockup-photon">Photon</span>
    </span>
  );
}

// Official Revyl white mark paired with loaded geometric sans wordmark.
function RevylWhiteLogo() {
  return (
    <span className="partner-lockup partner-lockup-tight" aria-hidden="true">
      <svg width="24" height="24" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
          d="M8.92995 16.001L15.9994 23.0422L13.4303 25.601L3.79167 16.001L13.4303 6.40104L15.9994 8.95984L8.92995 16.001Z"
          fill="#FFFFFF"
        />
        <path
          d="M28.2086 16.001L18.57 25.601L16.0009 23.0422L23.0704 16.001L15.9974 8.95984L18.5665 6.40104L28.2052 16.001H28.2086Z"
          fill="#FFFFFF"
        />
        <path
          d="M11.5 15.9996L15.9969 11.5208L20.4938 15.9996L15.9969 20.4784L11.5 15.9996Z"
          fill="#FFFFFF"
        />
      </svg>
      <span className="partner-lockup-wordmark partner-lockup-revyl">Revyl</span>
    </span>
  );
}

function renderPartnerMark(partner: PartnerEntry) {
  if (partner.kind === "treg") {
    return <TregWhiteLogo />;
  }
  if (partner.kind === "photon") {
    return <PhotonWhiteLogo />;
  }
  if (partner.kind === "revyl") {
    return <RevylWhiteLogo />;
  }
  if (partner.logoPath) {
    return (
      <img
        src={partner.logoPath}
        alt=""
        aria-hidden="true"
        className="partner-logo-img"
        style={partner.logoHeight ? { height: `${partner.logoHeight}px` } : undefined}
        loading="eager"
        decoding="async"
      />
    );
  }
  return partner.name;
}

export function PartnerLogos() {
  const openSlotCount = Math.max(0, TOTAL_PARTNER_SLOTS - PARTNERS.length);

  return (
    <section className="partners-section" aria-label="Build Break partners">
      <div className="partners-header">
        <span className="partners-label">Partners</span>
      </div>

      <div className="partners-grid">
        {PARTNERS.map((partner) => (
          <a
            key={partner.id}
            href={partner.href}
            target="_blank"
            rel="noreferrer"
            className="partner-tile"
            aria-label={partner.name}
          >
            {renderPartnerMark(partner)}
          </a>
        ))}

        {Array.from({ length: openSlotCount }).map((_, idx) =>
          idx === 0 ? (
            <div key={`slot-${idx}`} className="partner-tile open-slot">
              <span className="partner-slot-tba">More to be announced</span>
            </div>
          ) : (
            <div key={`slot-${idx}`} className="partner-tile open-slot" aria-hidden="true">
              <span className="partner-slot-mark">+</span>
            </div>
          ),
        )}

        <a
          href="https://x.com/waynesutton"
          target="_blank"
          rel="noreferrer"
          className="partner-cta"
        >
          <span>Join us: Ping</span>
          <span className="partner-cta-handle">@waynesutton</span>
        </a>
      </div>
    </section>
  );
}
