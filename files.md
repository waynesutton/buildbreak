# Project files

## Root
- `package.json` project scripts, React/Vite dependencies, `convex`, `@convex-dev/auth`, and `@convex-dev/static-hosting`
- `vite.config.ts` Vite build config with pinned port 5173, `STATIC_HOSTING_BASE_PATH` support, and React/Convex deduplication
- `tsconfig.json` TypeScript solution references for app and node configs
- `tsconfig.app.json` strict browser TypeScript compiler options for `src/`
- `tsconfig.node.json` TypeScript compiler options for `vite.config.ts`
- `index.html` generated document entry with SEO, AEO, GEO JSON-LD structured data, Open Graph tags, Twitter Card tags, favicons, and machine readable alternate links
- `.env.example` environment variable reference for local dev and production deploy
- `.gitignore` excludes dependencies, build artifacts, local env files, and Convex generated output
- `icon.png` Threadbear square project icon (`BB` monogram)
- `README.md` setup, environment variables, content updates, and deployment instructions
- `DESIGN.md` shared design tokens, interface patterns and artwork guidelines
- `task.md` project task tracker
- `changelog.md` user facing release history
- `files.md` codebase file index

## scripts/
- `generate-site-artifacts.mjs` build time generator reading `src/data/site-content.json` to emit `index.html`, `public/llms.txt`, `public/llms-full.txt`, `public/index.md`, `public/agent.json`, `public/robots.txt`, and `public/sitemap.xml` on every build and static hosting deploy
- `build-partner-print.mjs` builds the Build Break partner tracker Threadbear Print from `src/data/partner-tracker.json`

## public/
- `brand/` SVG wordmark and PNG artwork for Luma, social posts, widescreen slides and Open Graph
- `judges/*.webp` square portraits for the homepage judge roster
- `logos/*.svg` monochrome white SVG logos for confirmed Build Break partners (`convex.svg`, `workos.svg`, `firecrawl.svg`, `daytona.svg`, `treg.svg`, `photon.svg`, `composio.svg`, `mastra.svg`, `assemblyai.svg`, `revyl.svg`, `supermemory.svg`, `entire.svg`)
- `favicon.ico` multi-size 16x16, 32x32, and 48x48 browser favicon
- `favicon.svg` crisp vector SVG `BB` favicon
- `favicon-32x32.png` 32x32 PNG favicon
- `apple-touch-icon.png` 180x180 Apple touch icon
- `icon-192.png` 192x192 web manifest icon
- `icon-512.png` 512x512 web manifest icon
- `icon.png` 512x512 square brand icon
- `site.webmanifest` PWA web app manifest
- `og-image.png` 1200x630 Open Graph and X social card image
- `llms.txt` concise LLM discovery summary generated from `src/data/site-content.json`
- `llms-full.txt` complete LLM readable event dossier generated from `src/data/site-content.json`
- `index.md` Markdown version of the landing page with YAML frontmatter generated from `src/data/site-content.json`
- `agent.json` structured JSON feed for AI agents and automated consumers generated from `src/data/site-content.json`
- `robots.txt` crawler rules allowing search engines and AI bots plus sitemap pointer
- `sitemap.xml` XML sitemap indexing HTML and machine readable endpoints

## public/logos/
- `convex.svg` monochrome white Convex logo
- `workos.svg` monochrome white WorkOS logo
- `firecrawl.svg` monochrome white Firecrawl logo
- `daytona.svg` monochrome white Daytona logo
- `treg.svg` monochrome white Treg logo
- `photon.svg` monochrome white Photon logo
- `composio.svg` monochrome white Composio logo
- `mastra.svg` monochrome white Mastra logo
- `assemblyai.svg` monochrome white AssemblyAI logo
- `revyl.svg` monochrome white Revyl logo

## prds/
- `admin-submission-filters.md` weekly filters, private rejection reasons and verification scope
- `week-1-revyl.md` Week 1 discount and participant credit checks
- `build-break-landing-page.md` layout, visual tokens, backend schema, and verification plan
- `admin-user-search.md` admin search fields, role filter, privacy boundaries and checks
- `convex-auth-gallery-login.md` GitHub and Google sign-in, weekly gallery submissions, builder profile, and admin review plan
- `pixel-crew-judges.md` judge roster placement, visibility and layout checks

## convex/
- `convex.config.ts` registers `@convex-dev/static-hosting` at root `/`, `@convex-dev/auth` with GitHub and Google OAuth components at `/oauth/*`, and prefixes app HTTP routes under `/api`
- `auth.config.ts` Convex Auth JWT provider configuration
- `auth.ts` GitHub and Google OAuth sign-in, session refresh, and sign-out wiring with exact `SITE_URL` redirect allowlist
- `users.ts` `createUser` and `onSignIn` internal callbacks, `userContacts` email sync, `ADMIN_EMAILS` bootstrap, and `me` query
- `submissions.ts` authenticated screenshot upload URLs, server-validated weekly `upsertMySubmission` and `deleteMySubmission`, private `mySubmissions`, and public approved-only `listByWeek`
- `admin.ts` admin-gated user management (`listUsers`, `setAdmin`) and private rejection reasons, submission review and winner selection (`listSubmissions`, `setSubmissionStatus`, `setWinner`)
- `staticHosting.ts` exposes `getCurrentDeployment` for live deployment update prompts
- `schema.ts` defines `signups`, auth and submission tables (`users`, `userContacts`, `submissions`), plus conflict free analytics tables (`pageViews`, `activeSessions`, `sessionSummaries`, `hourlyStats`, `dailyStats`, `rollupCursor`)
- `signups.ts` `submitSignup` upsert mutation with handle/email validation and `getSignupCount` aggregate query
- `analytics.ts` conflict free `trackPageView`, `heartbeat`, public `getStats`, and single writer `rollupAnalytics` and `pruneActiveSessions` internal mutations
- `crons.ts` one minute intervals running `rollupAnalytics` and `pruneActiveSessions`
- `http.ts` public non PII `/api/geo` HTTP action reading coarse edge location headers without storing IPs
- `partnerStack.ts` partner ids builders can pick in the submit form's Built with checklist, read from `src/data/site-content.json`, plus `cleanStack` to drop unknown ids and repeats
- `tsconfig.json` TypeScript settings for Convex server functions, with `resolveJsonModule` so `partnerStack.ts` can read the partner list

## src/
- `main.tsx` React mount wiring `ConvexAuthProvider` when `VITE_CONVEX_URL` or `.convex.site` is active
- `App.tsx` landing page with the pixel prize total beside the wordmark, `/gallery`, `/submit`, `/profile`, `/admin`, `/stats`, `/brand`, and `/faq` routes, automatic `PageTracker`, and static hosting `UpdateBanner`
- `vite-env.d.ts` Vite client environment type declarations

## src/lib/
- `convexApi.ts` typed Convex function references (auth, users, submissions, admin, signups, and analytics) and deployment URL resolver
- `geo.ts` coarse privacy first region lookup (`/api/geo` with browser timezone fallback) and country labels
- `usePageTracker.tsx` non blocking anonymous per tab page view and 30 second presence heartbeat hook

## src/data/
- `site-content.json` site copy, launch dates, five week schedule, partners, judges sorted by first name, signup fields, and AEO/GEO FAQs
- `partner-tracker.json` canonical partner pipeline list tracking confirmed, not confirmed, and maybe companies for the Threadbear Print
- `schedule.ts` Dec 14 9am PT launch timestamp and five week Build Break schedule data sourced from `site-content.json`
- `partners.ts` monochrome white partner registry and grid slot count sourced from `site-content.json`
- `prizes/week-1.tsx` featured prizes and partner offers for Week 1
- `prizes/later-weeks.tsx` prize list for Weeks 2 to 5 until each has its own file
- `prizes/every-week.ts` partner offers shared by every week
- `prizes-preview/` local prize drafts and artwork excluded from Git and production builds

## src/styles/
- `prize-cards.css` featured items and partner cards that wrap into extra rows
- `component-canvas.css` responsive sample grid, zoom viewport and canvas controls
- `design-guide.css` responsive artwork previews, download controls, swatches and component examples
- `tokens.css` flat midnight terminal color tokens, typography scale, and responsive layout rules

## src/components/
- `AuthBar.tsx` header Submit, Log in, Sign up, and signed-in navigation bar plus GitHub/Google sign-in chooser modal
- `Community.tsx` Convex Discord links: the Community navbar link, the gallery bar and the Join the Discord link in How to enter
- `GalleryPages.tsx` public `/gallery`, authenticated `/submit` form with partner stack checklist and collapsible teammate fields, and private `/profile` page
- `AdminPage.tsx` admin-only `/admin` weekly status filters, rejection reason search and editing, winner picks and judge access
- `FaqPage.tsx` homepage Rules and FAQ toggle and the `/faq` page, both rendering the FAQ from `site-content.json`
- `DesignGuide.tsx` unlisted `/brand` page with `DESIGN.md`, event downloads, icons, site colors and interface examples
- `ComponentCanvas.tsx` interactive samples with zoom, saved order and a format picker shared with the event preview
- `BuildBreakWordmark.tsx` inline SVG layered pixel block `BUILD BREAK` wordmark with stepped wireframe echoes
- `Countdown.tsx` live ticking countdown to December 14, 2026 at 9:00 AM PT
- `StarterPrompt.tsx` hero How to enter panel: three steps, a button that copies the starter prompt from `site-content.json`, a link to the skill and a Submit your app link. Replaced `SignupForm.tsx` on the homepage
- `SignupForm.tsx` right column signup card connected to Convex with `Thanks. Get your tokens ready.` confirmation state
- `WeekSchedule.tsx` weekly prize schedule and manual box toggle
- `PrizePanel.tsx` public prize notice and optional local preview
- `PrizeCards.tsx` interactive prize illustrations, linked partner offers and optional participant credit details
- `PartnerLogos.tsx` stacked rows of monochrome white partner logos starting with Convex and `@waynesutton` CTA
- `PartnerDocs.tsx` Docs section: one terminal row per partner with docs and agent prompt links from `site-content.json`
- `Judges.tsx` responsive roster below Partners with portraits, personal X links, pixel fallbacks and a local preview
- `Starfield.tsx` lightweight deterministic ASCII sky backdrop
- `CobeGlobe.tsx` flat midnight terminal Fibonacci dotted globe canvas with live mini laptop SVG visitor nodes, drag rotation, and label/spin toggles
- `StatsPage.tsx` public `/stats` split command deck with live visitor globe, four KPI tiles, 14 slot traffic pulse chart, nine time range filters, and four breakdown columns

- `prds/site-navigation.md` scope for site navigation and loading pages

## skills/buildbreak/

- `SKILL.md` the Build Break agent skill builders install in their repos: keeps `hackathon.md` current, detects partner use from repository evidence, and runs a submission check on request
- `references/log-format.md` the `hackathon.md` format, based on the Convex hackathon skill with a Partner stack field and a Partner evidence section
- `references/partners.md` generated partner list and detection signals, do not edit by hand

`scripts/generate-site-artifacts.mjs` copies this folder to `public/skills/buildbreak/` and builds `partners.md` from `src/data/site-content.json` and `src/data/partner-signals.json` (package and env var names per partner id).
