import { PrizeCards } from "../../components/PrizeCards";
import type { PrizePreviewProps } from "../../components/PrizePanel";
import { draw } from "./art";
import { everyWeekOffers } from "./every-week";

const featured = [
  { partner: "sentry", name: "Keychron keyboard", href: "https://sentry.io/", draw: (angle: number) => draw(0, angle - 23) },
  { partner: "convex", name: "Apple AirPods", href: "https://www.convex.dev/", draw: (angle: number) => draw(1, angle - 10) },
  {
    partner: "workos",
    name: "M5Stack Stopwatch",
    href: "https://shop.workos.com/product/m5stack-stopwatch",
    draw: (angle: number) => draw(2, angle - 18),
  },
  {
    partner: "assemblyai",
    name: "ESP32-S3 voice board",
    href: "https://www.waveshare.com/esp32-s3-audio-board.htm",
    draw: (angle: number) => draw(3, angle + 20),
  },
];

const offers = [
  { partner: "mastra", amount: "6 months", description: "of the Teams plan", href: "https://mastra.ai/pricing" },
  { partner: "assemblyai", amount: "$100", description: "in credits", href: "http://assembly.ai/harnoor" },
  { partner: "treg", amount: "$200", description: "in credits", href: "https://treg.to/" },
  { partner: "supermemory", amount: "3 months", description: "of the Scale plan", href: "https://supermemory.ai/pricing/" },
  { partner: "composio", amount: "6 months", description: "of Pro", href: "https://composio.dev/pricing/platform" },
  { partner: "daytona", amount: "$100", description: "in credits for each participant", href: "https://www.daytona.io/pricing" },
  { partner: "entire", amount: "$100", description: "in credits plus a $75 gift card", href: "https://entire.com/pricing" },
  { partner: "instabox", amount: "$100", description: "Builder plan", href: "https://instabox.sh/pricing" },
  { partner: "firecrawl", amount: "3 months", description: "of the Standard plan", href: "https://www.firecrawl.dev/pricing" },
  {
    partner: "anchorbrowser",
    amount: "$100",
    description: "in credits for each participant, about 1,000 browser tasks",
    href: "https://anchorbrowser.io/#pricing/compact",
  },
  ...everyWeekOffers,
  { partner: "revyl", amount: "$100 off", description: "the Pro plan (per org)", href: "https://revyl.com/pricing/" },
  {
    partner: "photon",
    amount: "$100",
    description: "in credits for every builder, plus $300 for the winning team",
    href: "https://photon.codes/pricing",
  },
];

export default function WeekOne(props: PrizePreviewProps) {
  return (
    <PrizeCards
      {...props}
      featured={featured}
      offers={offers}
      participantCredits={
        <>
          Daytona, Anchor Browser and Photon are providing credits to all participants. Claim Photon's $100 by signing up at{" "}
          <a href="https://app.beta.photon.codes/" target="_blank" rel="noreferrer">
            app.beta.photon.codes
          </a>
          . Daytona and Anchor Browser will send their credits soon.
        </>
      }
    />
  );
}
