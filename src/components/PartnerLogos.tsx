import { PARTNERS, TOTAL_PARTNER_SLOTS, type PartnerEntry } from "../data/partners";

// Clean monochrome white Convex emblem and wordmark for dark terminal canvas.
function ConvexWhiteLogo() {
  return (
    <svg
      width="116"
      height="24"
      viewBox="0 0 112 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M12.2 2.4C8.4 2.4 5.1 4.6 3.5 8.1C5.9 6.6 8.9 6.1 11.9 6.8C13.7 7.2 15.2 8.2 16.4 9.5L19.4 6.5C17.6 3.9 15.1 2.4 12.2 2.4Z"
        fill="#FFFFFF"
      />
      <path
        d="M3.1 9.5C2.1 12.6 2.8 16.2 5.1 18.8C7.1 21 9.9 22 12.6 21.8C10.1 20.4 8.3 18 7.8 15C7.5 13.1 7.8 11.2 8.6 9.6L3.1 9.5Z"
        fill="#FFFFFF"
      />
      <path
        d="M19.9 8.1L16.1 11.9C16.3 13.8 15.7 15.7 14.3 17.2C12.9 18.6 11.1 19.3 9.2 19.4C11.9 21.8 16.1 21.7 18.9 18.9C21.5 16.3 22 11.8 19.9 8.1Z"
        fill="#FFFFFF"
      />
      <text
        x="28"
        y="17"
        fill="#FFFFFF"
        fontFamily="'IBM Plex Sans', sans-serif"
        fontSize="15.5"
        fontWeight="600"
        letterSpacing="0.02em"
      >
        Convex
      </text>
    </svg>
  );
}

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

function renderPartnerMark(partner: PartnerEntry) {
  if (partner.kind === "convex") {
    return <ConvexWhiteLogo />;
  }
  if (partner.kind === "treg") {
    return <TregWhiteLogo />;
  }
  if (partner.kind === "photon") {
    return <PhotonWhiteLogo />;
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

        {Array.from({ length: openSlotCount }).map((_, idx) => (
          <div key={`slot-${idx}`} className="partner-tile open-slot" aria-hidden="true">
            <span className="partner-slot-mark">+</span>
          </div>
        ))}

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
