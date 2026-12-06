import { UpdateBanner } from "@convex-dev/static-hosting/react";
import { BuildBreakWordmark } from "./components/BuildBreakWordmark";
import { Countdown } from "./components/Countdown";
import { PartnerLogos } from "./components/PartnerLogos";
import { SignupForm } from "./components/SignupForm";
import { Starfield } from "./components/Starfield";
import { WeekSchedule } from "./components/WeekSchedule";
import { HERO_COPY } from "./data/schedule";

interface AppProps {
  convexConnected: boolean;
}

export function App({ convexConnected }: AppProps) {
  return (
    <div className="page-shell">
      <Starfield />

      {convexConnected ? (
        <UpdateBanner
          message="A newer Build Break page is live."
          buttonText="Reload"
        />
      ) : null}

      <main className="page-container">
        <section className="hero-grid" aria-label="Build Break overview and signup">
          <div className="hero-left">
            <BuildBreakWordmark />
            <Countdown />
            <p className="hero-copy">{HERO_COPY}</p>
          </div>

          <SignupForm convexConnected={convexConnected} />
        </section>

        <WeekSchedule />
        <PartnerLogos />

        <footer className="site-footer" aria-label="Machine readable site links">
          <a href="/llms.txt" className="footer-link">
            llms.txt
          </a>
          <a href="/index.md" className="footer-link">
            View Markdown
          </a>
        </footer>
      </main>
    </div>
  );
}
