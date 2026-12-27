import { useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, ChevronUp } from "lucide-react";
import { PARTNERS } from "../data/partners";
import { renderPartnerMark } from "./PartnerLogos";
import type { PrizePreviewProps } from "./PrizePanel";
import "../styles/prize-cards.css";

interface FeaturedPrize {
  partner: string;
  name: string;
  // Prize-specific page, such as a pricing page. Falls back to the partner site.
  href?: string;
  teamLimit?: boolean;
  artwork?: string;
  draw?: (angle: number) => string;
}

interface PrizeCardsProps extends PrizePreviewProps {
  spotlight?: boolean;
  featured: FeaturedPrize[];
  // ReactNode so a week can link to a claim page.
  participantCredits?: ReactNode;
  offers: { partner: string; amount: string; description: string; href?: string }[];
}

function SpinningPrize({ prize }: { prize: FeaturedPrize }) {
  const [angle, setAngle] = useState(0);
  const drag = useRef({ x: 0, angle: 0, moved: false });
  const frame = useRef(0);

  if (!prize.draw) return <div className="prize-spin prize-still"><img src={prize.artwork} alt="" /></div>;

  function turn(degrees: number) {
    cancelAnimationFrame(frame.current);
    setAngle(angle + degrees);
  }

  function spin(button: HTMLButtonElement) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return turn(45);
    cancelAnimationFrame(frame.current);
    const start = performance.now();
    const step = (now: number) => {
      if (!button.isConnected || button.closest("[inert]")) return;
      const t = Math.min(1, Math.max(0, now - start) / 1000);
      setAngle(angle + 360 * (1 - (1 - t) ** 2));
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }

  return (
    <button
      type="button"
      className="prize-spin"
      aria-label={`Spin ${prize.name}. Drag or use the arrow keys.`}
      title="Drag to spin"
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        cancelAnimationFrame(frame.current);
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, angle, moved: false };
      }}
      onPointerMove={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const distance = event.clientX - drag.current.x;
        if (Math.abs(distance) > 3) drag.current.moved = true;
        if (drag.current.moved) setAngle(drag.current.angle + (distance * 360) / event.currentTarget.clientWidth);
      }}
      onClick={(event) => {
        // A drag can end with a synthetic click. Keyboard clicks always count.
        if (!drag.current.moved || event.detail === 0) spin(event.currentTarget);
      }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        turn(event.key === "ArrowLeft" ? -45 : 45);
      }}
    >
      <img src={prize.draw(angle)} alt="" draggable={false} />
    </button>
  );
}

function partnerFor(id: string) {
  const partner = PARTNERS.find((entry) => entry.id === id);
  if (!partner) throw new Error(`Unknown prize partner: ${id}`);
  return partner;
}

export function PrizeCards({ spotlight, week, onClose, featured, offers, participantCredits }: PrizeCardsProps) {
  return (
    <section className="prize-panel prize-cards" aria-label={`${week.label} prizes`}>
      <header>
        <h2 className="prize-panel-title"><span aria-hidden="true">*</span> {week.label} prizes</h2>
        <span>{week.dates}</span>
        <button type="button" onClick={onClose}>Close the box <ChevronUp size={15} /></button>
      </header>
      {featured.length > 0 && (
        <div className={spotlight ? "prize-featured spotlight" : "prize-featured"}>
          {featured.map((item) => {
            const partner = partnerFor(item.partner);
            return (
              <div className="prize-feature" key={partner.id}>
                <a href={item.href ?? partner.href} target="_blank" rel="noreferrer" aria-label={`${partner.name}: ${item.name}`}>
                  <span>{renderPartnerMark(partner)} <ArrowUpRight size={14} /></span>
                  <strong>{item.name}</strong>
                  {item.teamLimit && <small>Teams of up to 2</small>}
                </a>
                <SpinningPrize prize={item} />
              </div>
            );
          })}
        </div>
      )}
      <div className="prize-offers">
        {offers.map((offer) => {
          const partner = partnerFor(offer.partner);
          return (
            <a
              key={partner.id}
              href={offer.href ?? partner.href}
              target="_blank"
              rel="noreferrer"
              aria-label={`${partner.name}: ${offer.amount} ${offer.description}`}
            >
              <span>{renderPartnerMark(partner)}</span>
              <span><strong>{offer.amount}</strong> {offer.description}</span>
              <ArrowUpRight size={14} />
            </a>
          );
        })}
      </div>
      {participantCredits && (
        <section className="prize-panel-rule prize-credits">
          <h3>Participant credits</h3>
          <p>{participantCredits}</p>
        </section>
      )}
      <p className="prize-panel-rule">Ship one app this week with a live URL, a public GitHub repo and a build log.</p>
    </section>
  );
}
