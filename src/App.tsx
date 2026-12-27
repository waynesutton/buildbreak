import { lazy, Suspense } from "react";
import { UpdateBanner } from "@convex-dev/static-hosting/react";
import { AuthBar } from "./components/AuthBar";
import { BuildBreakWordmark } from "./components/BuildBreakWordmark";
import { CommunityNavLink } from "./components/Community";
import { Countdown } from "./components/Countdown";
import { FaqPage, FaqToggle } from "./components/FaqPage";
import { PartnerDocs } from "./components/PartnerDocs";
import { PublicProfilePage } from "./components/ProfilePages";
import { GalleryPage, ProfilePage, SubmitPage } from "./components/GalleryPages";
import { Judges } from "./components/Judges";
import { PartnerLogos } from "./components/PartnerLogos";
import { Starfield } from "./components/Starfield";
import { StarterPrompt } from "./components/StarterPrompt";
import { WeekSchedule } from "./components/WeekSchedule";
import siteContent from "./data/site-content.json";
import { PageTracker } from "./lib/usePageTracker";
import { useScheduleNow } from "./lib/useScheduleNow";
import { closingWeek, homeWeekStatus } from "./lib/weekState";

// Only admins load this code.
const AdminPage = lazy(() => import("./components/AdminPage").then((module) => ({ default: module.AdminPage })));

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

  // Site stats moved into the admin. Old links still land there.
  if (path === "/stats") {
    window.location.replace("/admin?view=stats");
    return null;
  }

  // /profile is the signed-in builder's own page; /profile/<username> is public.
  const profileMatch = /^\/profile\/([^/]+)$/.exec(path);
  if (profileMatch) {
    let username = profileMatch[1];
    try {
      username = decodeURIComponent(username);
    } catch {
      // A malformed escape falls through to the not-found state.
    }
    return (
      <>
        <PageTracker convexConnected={convexConnected} path={path} />
        <PublicProfilePage username={username} convexConnected={convexConnected} />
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
    return (
      <Suspense fallback={null}>
        <AdminPage convexConnected={convexConnected} />
      </Suspense>
    );
  }

  // /login has no page of its own: it opens the sign-in chooser on the homepage.
  if (path === "/login") {
    window.location.replace("/?login=1");
    return null;
  }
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

  return <HomePage convexConnected={convexConnected} path={path} />;
}

function HomePage({ convexConnected, path }: AppProps & { path: string }) {
  const openChooser = new URLSearchParams(window.location.search).get("login") === "1";
  const now = useScheduleNow();
  const { headline, entryHeading } = homeWeekStatus(now);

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
            <div className="hero-brand">
              <BuildBreakWordmark />
              <div className="hero-prize">
                <svg viewBox="0 0 39 7" role="img" aria-label="Over $20,000" fill="currentColor">
                  <path d="M3 0h1v1h3v1H2v1h4v1h1v1H6v1H4v1H3V6H0V5h5V4H1V3H0V2h1V1h2Z" />
                  <path d="M9 0h5v1h1v2h-2v1h-2v1h-1v1h5v1H8V5h1V4h2V3h2V1h-3v1H8V1h1Z" />
                  <path fillRule="evenodd" d="M17 0h5v1h1v5h-1v1h-5V6h-1V1h1ZM18 1v5h3V1Z" />
                  <path d="M24 0h2v3h1V2h1V1h1V0h2v1h-1v1h-1v1h-1v1h1v1h1v1h1v1h-2V6h-1V5h-1V4h-1v3h-2Z" />
                  <path d="M35 1h1v2h3v1h-3v2h-1V4h-3V3h3Z" />
                </svg>
                <span>in prizes and cash</span>
              </div>
            </div>
            <Countdown now={now} headline={headline} closing={closingWeek(now)} />
            <p className="hero-copy">
              Build with Convex and our partners in a five-week virtual event open to builders
              everywhere. <span>A new prize unlocks every Monday.</span>
            </p>
          </div>

          {/* The signup form came off the homepage once Week 1 went live. SignupForm.tsx stays for later. */}
          <StarterPrompt entryHeading={entryHeading} />
        </section>

        {/*
        <nav className="page-nav" aria-label="Main navigation">
          {primaryPages.map(({ href, label }) => (
            <a key={href} href={href}>{label}</a>
          ))}
        </nav>
        */}
        <WeekSchedule connected={convexConnected} now={now} />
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
