import { PrizeCards } from "../../components/PrizeCards";
import type { PrizePreviewProps } from "../../components/PrizePanel";
import { everyWeekOffers } from "./every-week";

// Weeks 2 to 5 until each gets its own week-N.tsx with that week's prizes.
export default function LaterWeek(props: PrizePreviewProps) {
  return <PrizeCards {...props} featured={[]} offers={everyWeekOffers} />;
}
