import { useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, ChevronUp, Link2 } from "lucide-react";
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
  // A photo of the other side turns the still artwork into a card that twirls when tapped.
  backArtwork?: string;
  draw?: (angle: number) => string;
}

// Shows whichever side faces the viewer. The back is pre-turned so its print never reads mirrored.
function TurningArtwork({ front, back, angle }: { front: string; back: string; angle: number }) {
  const showsFront = Math.cos((angle * Math.PI) / 180) >= 0;
  return (
    <span className="prize-turn" style={{ transform: `perspective(900px) rotateY(${showsFront ? angle : angle + 180}deg)` }}>
      <img src={showsFront ? front : back} alt="" draggable={false} />
    </span>
  );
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

  const back = prize.artwork && prize.backArtwork;
  if (!prize.draw && !back) return <div className="prize-spin prize-still"><img src={prize.artwork} alt="" /></div>;
  // One and a half turns, so a tap twirls the prize and lands on its other side.
  const tapTurn = back ? 540 : 360;

  function turn(degrees: number) {
    cancelAnimationFrame(frame.current);
    setAngle(angle + degrees);
  }

  function spin(button: HTMLButtonElement) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return turn(back ? 180 : 45);
    cancelAnimationFrame(frame.current);
    const start = performance.now();
    const duration = back ? 1300 : 1000;
    const step = (now: number) => {
      if (!button.isConnected || button.closest("[inert]")) return;
      const t = Math.min(1, Math.max(0, now - start) / duration);
      setAngle(angle + tapTurn * (1 - (1 - t) ** 2));
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }

  return (
    <button
      type="button"
      className="prize-spin"
      aria-label={back ? `Turn ${prize.name} around. Tap, drag or use the arrow keys.` : `Spin ${prize.name}. Drag or use the arrow keys.`}
      title={back ? "Tap to turn it around" : "Drag to spin"}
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
      {back ? (
        <TurningArtwork front={prize.artwork!} back={back} angle={angle} />
      ) : (
        <img src={prize.draw!(angle)} alt="" draggable={false} />
      )}
    </button>
  );
}

// Shareable link, such as buildbreak.sh/#week-3, that opens this week's box on the homepage.
export function WeekLink({ week }: { week: PrizePreviewProps["week"] }) {
  return (
    <a className="week-anchor" href={`#${week.id}`} aria-label={`Link to ${week.label} prizes`} title={`Link to ${week.label}`}>
      <Link2 size={14} aria-hidden="true" />
    </a>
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
        <h2 className="prize-panel-title"><span aria-hidden="true">*</span> {week.label} prizes <WeekLink week={week} /></h2>
        <span>{week.dates}</span>
        <button type="button" onClick={onClose}>Close the box <ChevronUp size={15} /></button>
      </header>
      {featured.length > 0 && (
        <div className={spotlight ? "prize-featured spotlight" : "prize-featured"} data-count={featured.length}>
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
