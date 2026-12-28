# Project files

## Weekly prize releases

- `convex/prizeModel.ts` and `convex/prizes.ts` validate drafts and schedule publication per week. `PRIZE_WEEKS` holds each week's release time, close time and prize counts.
- `src/lib/prizeApi.ts` and `src/components/AdminPrizes.tsx` connect the super admin preview and queue to Convex, with a week switch.
- `scripts/test-analytics-retention.ts` checks the 30 day raw analytics cleanup, unchanged admin totals, uncounted records and large backlogs with Bun and convex-test.
- `scripts/test-gallery-markdown.ts` calls the gallery Markdown routes with stubbed queries and checks week files, the whole gallery, winners, escaping, unknown weeks and weeks not yet open with Bun.
- `scripts/test-submission-media.ts` checks optional image and video saving, refused links, public visibility and video embeds with Bun and convex-test.
- `scripts/test-judge-votes.ts` checks voter names, notes, vote times and admin-only access with Bun and convex-test.
- `scripts/test-winner-posts.ts` checks X post text, length, access, stale runs and backfill with Bun and convex-test.
- `scripts/test-prize-checklist.ts` checks prize list import, access, private weeks, checkmarks and edits with Bun and convex-test.
- `scripts/test-ai-text.ts` checks AI review text limits and old cut text with Bun or Node 24.
- `scripts/test-admin-ranking.ts` checks ranking order, ties and missing values with Bun or Node 24.
- `scripts/test-deadline.ts` checks that the countdown matches the server's close times for all five weeks, plus time zone labels, with Bun.
- `scripts/test-submission-draft.ts` checks which week a draft shows in, damaged drafts, separate accounts and refused storage with Bun.
- `scripts/test-gallery-search.ts` checks which gallery fields search finds, short words, pasted links, accents and best match order with Bun.
- `scripts/test-gallery-filters.ts` checks public gallery and admin submission sort modes, stack counts, stack filters and card dates with Bun or Node 24.
- `scripts/test-prizes.ts` checks access, revisions and scheduling with Bun and convex-test. `WEEK=week-2` replays an earlier week.
- `prds/week-two-release.md` describes the Week 2 handoff.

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
- `DESIGN-ADMIN.md` admin layout, tokens, shared parts and how to add a section
- `DESIGN.md` shared design tokens, interface patterns and artwork guidelines
- `task.md` project task tracker
- `changelog.md` user facing release history
- `files.md` codebase file index

## scripts/
- `test-eligibility.mjs` offline checks for eligibility, access, stale jobs and weekly batches
- `generate-site-artifacts.mjs` build time generator reading `src/data/site-content.json` to emit `index.html`, `public/llms.txt`, `public/llms-full.txt`, `public/index.md`, `public/agent.json`, `public/robots.txt`, and `public/sitemap.xml` on every build and static hosting deploy
- `build-email-logos.mjs` makes the PNG partner logo tiles for emails in `public/email/partners/` from the SVG logos in `public/logos/`. Run it by hand after adding or changing a partner logo. Needs Google Chrome and ImageMagick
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
- `gallery-overnight.md` weekly auto-approval, live counts, reopening times and previous-week gallery links
- `public-profiles.md` public builder profiles, username rules, backfill and privacy boundaries
- `gallery-wide-grid.md` public gallery layout and responsive checks
- `email-perks-prizes.md` participant perks, the three emails, send rules and deployment variables
- `submission-eligibility.md` eligibility checks, limits and admin workflow
- `admin-submission-filters.md` weekly filters, private rejection reasons and verification scope
- `week-1-revyl.md` Week 1 discount and participant credit checks
- `build-break-landing-page.md` layout, visual tokens, backend schema, and verification plan
- `admin-user-search.md` admin search fields, role filter, privacy boundaries and checks
- `convex-auth-gallery-login.md` GitHub and Google sign-in, weekly gallery submissions, builder profile, and admin review plan
- `pixel-crew-judges.md` judge roster placement, visibility and layout checks

## convex/
- `profiles.ts` public `byUsername` profile with approved projects only, `mine` and `updateMine` for profile URL, X and LinkedIn, `assignUsername` and the one-time `backfillUsernames`
- `superAdmin.ts` `SUPER_ADMIN_EMAILS` check against the verified sign-in email, used by email, perks and admin role functions
- `perks.ts` super admin perk editor (`list`, `save`, `setApproved`, `remove`) and `listMine` for signed-in profiles
- `email.ts` Resend client, dry-run gate, campaigns (test, approve, send, schedule, cancel, resume, optional winner spotlights), welcome queue and recipient tracking, separate one-time archivable welcome backfill email, delivery events, unsubscribes and the Admin > Email queries
- `emailTemplates.ts` pure HTML and text rendering for the perks, welcome and weekly prize emails (including optional winner spotlight cards), plus their starting copy, and the partner logo grid under the Submit your app button built from `src/data/site-content.json`
- `eligibility.ts` schedules checks, discards stale results, checks duplicate links and applies weekly auto-approval
- `repeats.ts` finds the first earlier week an app was entered in, as a note for judges
- `eligibilityModel.ts` private submission report and per-check validators
- `scan.ts` checks public demos and GitHub repositories for eligibility signals
- `convex.config.ts` registers `@convex-dev/static-hosting` at root `/`, `@convex-dev/auth` with GitHub and Google OAuth components at `/oauth/*`, and prefixes app HTTP routes under `/api`
- `auth.config.ts` Convex Auth JWT provider configuration
- `auth.ts` GitHub and Google OAuth sign-in, session refresh, and sign-out wiring with exact `SITE_URL` redirect allowlist
- `users.ts` `createUser` and `onSignIn` internal callbacks, `userContacts` email sync, `ADMIN_EMAILS` bootstrap, a profile username for every account, and `me` query
- `submissions.ts` authenticated screenshot upload URLs, server-validated weekly `upsertMySubmission` and `deleteMySubmission`, private `mySubmissions`, and public approved count and approved-only `listByWeek` with each builder's profile username
- `admin.ts` admin-gated user management (`listUsers`, `setAdmin`) and weekly auto-approval settings, eligibility checks, private rejection reasons, submission review and winner selection (`listSubmissions`, `setSubmissionStatus`, `setWinner`)
- `staticHosting.ts` exposes `getCurrentDeployment` for live deployment update prompts
- `schema.ts` defines `signups`, auth, weekly gallery approval settings and submission tables (`users`, `userContacts`, `submissions`), plus conflict free analytics tables (`pageViews`, `activeSessions`, `sessionSummaries`, `hourlyStats`, `dailyStats`, `rollupCursor`)
- `signups.ts` `submitSignup` upsert mutation with handle/email validation and internal `getSignupCount` total, not readable from the site
- `analytics.ts` conflict free `trackPageView`, `heartbeat`, admin-only `getStats`, and single writer `rollupAnalytics` and `pruneActiveSessions` internal mutations, and `pruneRawAnalytics`, which deletes counted raw records after 30 days
- `crons.ts` one minute intervals running `rollupAnalytics` and `pruneActiveSessions`, plus a daily `pruneRawAnalytics`
- `http.ts` public non PII `/api/geo` HTTP action reading coarse edge location headers without storing IPs, plus the live gallery Markdown routes `/api/gallery.md` and `/api/gallery/<week>.md`
- `galleryMarkdown.ts` pure renderers that turn public gallery cards and published winners into Markdown, escaping builder text and link characters
- `partnerStack.ts` partner ids builders can pick in the submit form's Built with checklist, read from `src/data/site-content.json`, plus `cleanStack` to drop unknown ids and repeats
- `tsconfig.json` TypeScript settings for Convex server functions, with `resolveJsonModule` so `partnerStack.ts` can read the partner list

## src/
- `main.tsx` React mount wiring `ConvexAuthProvider` when `VITE_CONVEX_URL` or `.convex.site` is active
- `App.tsx` landing page with the pixel prize total beside the wordmark and a gold Monday announcement, `/gallery`, `/submit`, `/profile`, public `/profile/<username>`, `/admin`, `/brand`, and `/faq` routes, automatic `PageTracker`, and static hosting `UpdateBanner`
- `vite-env.d.ts` Vite client environment type declarations

## src/lib/
- `convexApi.ts` typed Convex function references (auth, users, submissions, admin, signups, and analytics) and deployment URL resolver
- `videoEmbed.ts` turns YouTube, Vimeo, Loom, Google Drive and video file links into a playable source
- `geo.ts` coarse privacy first region lookup (`/api/geo` with browser timezone fallback) and country labels
- `useStored.ts` one setting saved in this browser
- `useMedia.ts` media query hook and the shared phone query
- `useKeepFocus.ts` returns keyboard focus after saves, confirm steps and decisions in the admin
- `adminRanking.ts` shared places for the AI and judge rankings in Admin > Submissions
- `deadline.ts` last-day window, time left and deadline labels
- `clock.ts` current time, with a local-only `?now=<ISO>` start for previews
- `submissionDraft.ts` unsubmitted `/submit` text kept in the browser per account, and which week it belongs to
- `submissionFilters.ts` shared sort modes, partner stack counts, stack filters and card date helpers for `/gallery` and Admin > Submissions
- `gallerySearch.ts` matches and ranks `/gallery` cards for a search
- `useWeekCards.ts` live gallery cards and approved count for one week or all of them
- `useAdminLocation.ts` admin section, week, ranking and open record in the URL
- `usePageTracker.tsx` non blocking anonymous per tab page view and 30 second presence heartbeat hook

## src/data/
- `partner-signals.json` shared package, host, file and environment signals for partner detection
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
- `admin.css` admin light and dark tokens, shell, controls, split view and tables, scoped under `.adm`
- `tokens.css` flat midnight terminal color tokens, typography scale, and responsive layout rules

## src/components/
- `AuthBar.tsx` header Submit, Log in, Sign up, and signed-in navigation bar plus GitHub/Google sign-in chooser modal
- `Community.tsx` Convex Discord links: the Community navbar link, the gallery bar and the Join the Discord link in How to enter
- `GallerySearch.tsx` search icon on `/gallery` that opens into a search field
- `GalleryPages.tsx` responsive public `/gallery` grid with week, All weeks and Winners tabs, live counts and project initials for missing screenshots, authenticated `/submit` form with optional app image and demo video link, partner stack checklist and collapsible teammate fields, private `/profile` page, a View Markdown link to the live gallery Markdown for the open tab, and the `ProjectCard` shared with public profiles
- `ProfilePages.tsx` public `/profile/<username>` page: avatar, GitHub, X and LinkedIn links, and approved projects
- `ProfileSettings.tsx` profile URL, X and LinkedIn form on `/profile`
- `AdminEmail.tsx` super admin Email section: weekly prize and perks emails, welcome email and backfill, perks editor and delivery log
- `AdminPage.tsx` `/admin` access gate and section switch, loaded only on that page
- `AdminResizer.tsx` drag handles, pane limits and saved widths for the admin
- `AdminShell.tsx` admin sidebar, phone tabs, light and dark theme, account menu and the `ADMIN_NAV` list
- `AdminUi.tsx` shared admin parts: buttons, fields, status, confirm, split list, record, drawer, toasts and unsaved drafts
- `AdminSubmissions.tsx` weekly review queue, AI ranking and judge ranking as an inbox or table, filters, search, AI scan controls, auto-approve and keyboard shortcuts
- `AdminSubmissionDetail.tsx` one submission: AI review, eligibility, judge votes, builder contact and the decision buttons
- `AdminVideo.tsx` demo video player shared by Submissions and Winners
- `AdminWinners.tsx` winner slots, X posts, prize checklists, publishing, partner sheets, CSV export and the winner email composer
- `AdminUsers.tsx` user search, admins filter and role changes
- `FaqPage.tsx` homepage Rules and FAQ toggle and the `/faq` page, both rendering the FAQ from `site-content.json`
- `DesignGuide.tsx` unlisted `/brand` page with `DESIGN.md`, event downloads, icons, site colors and interface examples
- `ComponentCanvas.tsx` interactive samples with zoom, saved order and a format picker shared with the event preview
- `BuildBreakWordmark.tsx` inline SVG layered pixel block `BUILD BREAK` wordmark with stepped wireframe echoes
- `Countdown.tsx` homepage event panel: launch countdown, weekly headline, or the last-day clock
- `SubmissionDraft.tsx` notice on a closed `/submit` page with text that was never submitted, plus the draft hook
- `DeadlineTimer.tsx` live clock for a week's last 24 hours with the deadline in the visitor's time zone and PT, used on the homepage, `/gallery` and `/submit`
- `StarterPrompt.tsx` hero How to enter panel: three steps, a button that copies the starter prompt from `site-content.json`, a link to the skill and a Submit your app link. Replaced `SignupForm.tsx` on the homepage
- `SignupForm.tsx` right column signup card connected to Convex with `Thanks. Get your tokens ready.` confirmation state
- `WeekSchedule.tsx` weekly prize schedule and manual box toggle
- `PrizePanel.tsx` public prize notice and optional local preview
- `PrizeCards.tsx` interactive prize illustrations, linked partner offers and optional participant credit details
- `PartnerLogos.tsx` stacked rows of monochrome white partner logos starting with Convex and `@waynesutton` CTA
- `PartnerDocs.tsx` Docs section: one terminal row per partner with docs and agent prompt links from `site-content.json`
- `Judges.tsx` responsive roster below Partners with portraits, personal X links, pixel fallbacks and a local preview
- `Starfield.tsx` lightweight deterministic ASCII sky backdrop
- `CobeGlobe.tsx` dotted globe of visitors online now for admin site stats, in both admin themes
- `AdminStats.tsx` admin site stats: figures, traffic chart, ranked lists and visitors online now

- `prds/site-navigation.md` scope for site navigation and loading pages

## skills/buildbreak/

- `SKILL.md` the Build Break agent skill builders install in their repos: keeps `hackathon.md` current, detects partner use from repository evidence, and runs a submission check on request
- `references/log-format.md` the `hackathon.md` format, based on the Convex hackathon skill with a Partner stack field and a Partner evidence section
- `references/partners.md` generated partner list and detection signals, do not edit by hand

- `winnerPosts.ts` starts, stores and lists the X post for each picked winner, super admins only
- `winnerPostText.ts` builds the post text, cleans the AI sentence and counts length the way X does
- `prizeChecklist.ts` prize list per week, what each winner has been sent, and the private CLI import
- `aiText.ts` fits AI review text to a limit on a full sentence or word, and tidies text older scans cut
`scripts/generate-site-artifacts.mjs` copies this folder to `public/skills/buildbreak/` and builds `partners.md` from `src/data/site-content.json` and `src/data/partner-signals.json` (package and env var names per partner id).
