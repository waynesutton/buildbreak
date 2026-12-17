import { UpdateBanner } from "@convex-dev/static-hosting/react";
import { AdminPage } from "./components/AdminPage";
import { AuthBar } from "./components/AuthBar";
import { BuildBreakWordmark } from "./components/BuildBreakWordmark";
import { CommunityNavLink } from "./components/Community";
import { Countdown } from "./components/Countdown";
import { FaqPage, FaqToggle } from "./components/FaqPage";
import { PartnerDocs } from "./components/PartnerDocs";
import { GalleryPage, ProfilePage, SubmitPage } from "./components/GalleryPages";
import { Judges } from "./components/Judges";
import { PartnerLogos } from "./components/PartnerLogos";
import { Starfield } from "./components/Starfield";
import { StarterPrompt } from "./components/StarterPrompt";
import { StatsPage } from "./components/StatsPage";
import { WeekSchedule } from "./components/WeekSchedule";
import { HERO_LINES } from "./data/schedule";
import siteContent from "./data/site-content.json";
import { PageTracker } from "./lib/usePageTracker";

const primaryPages = [
  { href: "/about", label: "About" },
  { href: "/getting-started", label: "Getting Started" },
  { href: "/gallery", label: "Gallery" },
  { href: "/login", label: "Login" },
];

const footerPages = [
  { href: "/faq", label: "FAQ" },
  { href: "/rules", label: "Rules" },
  { href: "/terms", label: "Terms" },
];

interface AppProps {
  convexConnected: boolean;
}

export function App({ convexConnected }: AppProps) {
  const rawPath = window.location.pathname.replace(/\/$/, "");
  const path = rawPath || "/";

  if (path === "/stats") {
    return (
      <>
        <PageTracker convexConnected={convexConnected} path={path} />
        <StatsPage convexConnected={convexConnected} />
      </>
    );
  }

  if (path === "/gallery" || path === "/profile" || path === "/submit") {
    const Page = path === "/gallery" ? GalleryPage : path === "/profile" ? ProfilePage : SubmitPage;
    return (
      <>
        <PageTracker convexConnected={convexConnected} path={path} />
        <Page convexConnected={convexConnected} />
      </>
    );
  }

  if (path === "/faq") {
    return (
      <>
        <PageTracker convexConnected={convexConnected} path={path} />
        <FaqPage />
      </>
    );
  }

  if (path === "/admin") {
    return <AdminPage convexConnected={convexConnected} />;
  }

  // /login has no page of its own: it opens the sign-in chooser on the homepage.
  if (path === "/login") {
    window.location.replace("/?login=1");
    return null;
  }
  const openChooser = new URLSearchParams(window.location.search).get("login") === "1";

  const page = [...primaryPages, ...footerPages].find(({ href }) => href === path);

  if (page) {
    return (
      <div className="page-shell">
        <PageTracker convexConnected={convexConnected} path={path} />
        <title>{page.label + " | Build Break"}</title>
        <Starfield />
        <main className="page-container loading-page">
          <a href="/" className="footer-link">← Build Break</a>
          <h1>{page.label}</h1>
          <code>loading...<span className="cli-cursor" aria-hidden="true" /></code>
        </main>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <PageTracker convexConnected={convexConnected} path={path} />
      <Starfield />

      {convexConnected ? (
        <UpdateBanner
          message="A newer Build Break page is live."
          buttonText="Reload"
        />
      ) : null}

      <main className="page-container">
        {convexConnected ? (
          <header className="home-auth">
            <nav className="home-nav-links" aria-label="Site">
              <a href="/gallery" className="home-nav-link">Gallery</a>
              <a href="#faq" className="home-nav-link">FAQ</a>
              <CommunityNavLink className="home-nav-link" />
            </nav>
            <AuthBar openChooser={openChooser} />
          </header>
        ) : null}
        <section className="hero-grid" aria-label="Build Break overview and how to enter">
          <div className="hero-left">
            <BuildBreakWordmark />
            <Countdown />
            <p className="hero-copy">
              {HERO_LINES.map((line) => (
                <span key={line} className="hero-line">{line}</span>
              ))}
            </p>
          </div>

          {/* The signup form came off the homepage once Week 1 went live. SignupForm.tsx stays for later. */}
          <StarterPrompt />
        </section>

        {/*
        <nav className="page-nav" aria-label="Main navigation">
          {primaryPages.map(({ href, label }) => (
            <a key={href} href={href}>{label}</a>
          ))}
        </nav>
        */}
        <WeekSchedule />
        <PartnerLogos />
        <Judges judges={siteContent.judges} />
        <PartnerDocs />
        <FaqToggle />

        <footer className="site-footer" aria-label="Site links">
          {/*
          <nav className="footer-nav" aria-label="Event information">
            {footerPages.map(({ href, label }) => (
              <a key={href} href={href} className="footer-link">{label}</a>
            ))}
          </nav>
          */}
          <a href="/llms.txt" className="footer-link">
            llms.txt
          </a>
          <a href="/index.md" className="footer-link">
            View Markdown
          </a>
          {/* Build Break runs under Convex's legal pages, same links as the sign-in dialog */}
          <a href="https://www.convex.dev/legal/privacy" className="footer-link" target="_blank" rel="noreferrer">
            Privacy
          </a>
          <a href="https://www.convex.dev/legal/tos" className="footer-link" target="_blank" rel="noreferrer">
            Terms
          </a>
        </footer>
      </main>
    </div>
  );
}
