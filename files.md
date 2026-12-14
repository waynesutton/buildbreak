# Project files

## Root
- `package.json` project scripts, React/Vite dependencies, `convex`, and `@convex-dev/static-hosting`
- `vite.config.ts` Vite build config with `STATIC_HOSTING_BASE_PATH` support and React/Convex deduplication
- `tsconfig.json` TypeScript solution references for app and node configs
- `tsconfig.app.json` strict browser TypeScript compiler options for `src/`
- `tsconfig.node.json` TypeScript compiler options for `vite.config.ts`
- `index.html` generated document entry with SEO, AEO, GEO JSON-LD structured data, Open Graph tags, Twitter Card tags, favicons, and machine readable alternate links
- `.env.example` environment variable reference for local dev and production deploy
- `.gitignore` excludes dependencies, build artifacts, local env files, and Convex generated output
- `icon.png` Threadbear square project icon (`BB` monogram)
- `README.md` setup, environment variables, content updates, and deployment instructions
- `task.md` project task tracker
- `changelog.md` user facing release history
- `files.md` codebase file index

## scripts/
- `generate-site-artifacts.mjs` build time generator reading `src/data/site-content.json` to emit `index.html`, `public/llms.txt`, `public/llms-full.txt`, `public/index.md`, `public/agent.json`, `public/robots.txt`, and `public/sitemap.xml` on every build and static hosting deploy
- `build-partner-print.mjs` builds the Build Break partner tracker Threadbear Print from `src/data/partner-tracker.json`

## public/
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
- `build-break-landing-page.md` layout, visual tokens, backend schema, and verification plan
- `pixel-crew-judges.md` judge roster placement, visibility and layout checks

## convex/
- `convex.config.ts` registers `@convex-dev/static-hosting` at root `/` and prefixes app HTTP routes under `/api`
- `staticHosting.ts` exposes `getCurrentDeployment` for live deployment update prompts
- `schema.ts` defines `signups` plus conflict free analytics tables (`pageViews`, `activeSessions`, `sessionSummaries`, `hourlyStats`, `dailyStats`, `rollupCursor`)
- `signups.ts` `submitSignup` upsert mutation with handle/email validation and `getSignupCount` aggregate query
- `analytics.ts` conflict free `trackPageView`, `heartbeat`, public `getStats`, and single writer `rollupAnalytics` and `pruneActiveSessions` internal mutations
- `crons.ts` one minute intervals running `rollupAnalytics` and `pruneActiveSessions`
- `http.ts` public non PII `/api/geo` HTTP action reading coarse edge location headers without storing IPs
- `tsconfig.json` TypeScript settings for Convex server functions

## src/
- `main.tsx` React mount wiring `ConvexProvider` when `VITE_CONVEX_URL` or `.convex.site` is active
- `App.tsx` above the fold landing page, `/stats` route, automatic `PageTracker`, and static hosting `UpdateBanner`
- `vite-env.d.ts` Vite client environment type declarations

## src/lib/
- `convexApi.ts` typed Convex function references (signups and analytics) and deployment URL resolver
- `geo.ts` coarse privacy first region lookup (`/api/geo` with browser timezone fallback) and country labels
- `usePageTracker.tsx` non blocking anonymous per tab page view and 30 second presence heartbeat hook

## src/data/
- `site-content.json` site copy, launch dates, five week schedule, partners, judges, signup fields, and AEO/GEO FAQs
- `partner-tracker.json` canonical partner pipeline list tracking confirmed, not confirmed, and maybe companies for the Threadbear Print
- `schedule.ts` Dec 14 9am PT launch timestamp and five week Build Break schedule data sourced from `site-content.json`
- `partners.ts` monochrome white partner registry and grid slot count sourced from `site-content.json`

## src/styles/
- `tokens.css` flat midnight terminal color tokens, typography scale, and responsive layout rules

## src/components/
- `BuildBreakWordmark.tsx` inline SVG layered pixel block `BUILD BREAK` wordmark with stepped wireframe echoes
- `Countdown.tsx` live ticking countdown to December 14, 2026 at 9:00 AM PT
- `SignupForm.tsx` right column signup card connected to Convex with `Thanks. Get your tokens ready.` confirmation state
- `WeekSchedule.tsx` five column weekly challenge strip
- `PartnerLogos.tsx` stacked rows of monochrome white partner logos starting with Convex and `@waynesutton` CTA
- `PartnerDocs.tsx` Docs section: one terminal row per partner with docs and agent prompt links from `site-content.json`
- `Judges.tsx` responsive roster below Partners with portraits, personal X links, pixel fallbacks and a local preview
- `Starfield.tsx` lightweight deterministic ASCII sky backdrop
- `CobeGlobe.tsx` flat midnight terminal Fibonacci dotted globe canvas with live mini laptop SVG visitor nodes, drag rotation, and label/spin toggles
- `StatsPage.tsx` public `/stats` split command deck with live visitor globe, four KPI tiles, 14 slot traffic pulse chart, nine time range filters, and four breakdown columns

- `prds/site-navigation.md` scope for site navigation and loading pages
