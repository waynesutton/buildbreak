# Changelog

All notable changes to Build Break are documented here.

## [Unreleased]

### Added

- Admin > Submissions tells judges when an app was also entered in an earlier week, with a link to that entry and an Earlier week filter. It matches on repository, live URL, or builder plus app name. Repeats are allowed, so it's only a note: it never flags, rejects or holds back an entry, and builders don't see it.
- Each week's prize box has a small link icon beside its title. Links like `buildbreak.sh/#week-2` open that week's box on the homepage and scroll to it. Locked weeks ignore the link.
- Week 3 prizes release the same way as Week 2: a private sheet loaded in Admin > Prizes, previewed, then queued for Monday 9 AM PT. Admin > Prizes has a Week 2 and Week 3 switch, and each week sets its own prize and offer counts. Any week with a published sheet can open on the homepage. Week 3 leads with Sentry's Alpha Industries jacket, which twirls around to its back print when tapped or dragged, beside Convex's Marshall Willen II speaker.
- Local dev can preview an unpublished week with `?preview=week-3`, which reads the private sheet in `prds/private/`. Production builds leave that code out.

- `/gallery` cards show the time each app was added as well as the date, in the visitor's own time zone, like "Added Dec 27 at 8:05 PM PST". A later edit gets its own Updated line, now including edits made the same day.
- The "How do I submit?" FAQ answer and the Build Break agent skill now mention the optional app image and demo video, with the suggested limit of 3 minutes. The skill never reports a missing image or video as a problem.
- `/gallery` has search. The search icon beside Sort opens a field that finds submissions by app name, description, builder, teammate, handle, partner or link, with results as you type. It starts on a new All weeks tab, and the tabs narrow it to one week or to Winners. Results put app name matches first, work with the sort and stack filters, and have a link you can share, like `/gallery?week=all&q=voice`.
- `/submit` keeps what a builder types in their browser until it's submitted, so a refresh or the weekly deadline no longer wipes it. If the week closes first, the closed page shows the text with a Copy button, and an app that was never submitted is waiting in the next week's form. The deadline itself hasn't changed: nothing is submitted for the builder. Images have to be added again.
- A live countdown shows on the homepage, `/gallery` and `/submit` for the last 24 hours of each week. It ends when the form closes: Sunday 11:59 PM PT for Weeks 1 to 4 and Friday 5:00 PM PT for Week 5. Visitors outside Pacific time see the deadline in their own time zone too.
- Raw page view and session records are deleted 30 days after they're recorded, in a daily cleanup at 09:30 UTC. Hourly and daily totals are kept forever, so every range in Admin > Site stats reads the same. Records that haven't been counted yet are never deleted.
- Revyl joins the participant credits: every prize panel and the FAQ now list Revyl, Daytona, Photon and Anchor Browser as sent by email at sign up, in a bold note that says these are the only participant credits. Daytona's offer reads "per builder". `prizes:amendOffers` is a CLI-only fix for a published week's offer copy, used to add Revyl's $100 weekly credits per builder to Week 2.
- The gallery is now available as live Markdown: `/api/gallery.md` has every week plus published winners, and `/api/gallery/week-1.md` through `week-5.md` have one week each. Convex builds them from the public gallery queries on each request, so a newly approved project shows up right away and only approved projects and public fields appear. `/gallery` has a View Markdown link for the tab you're on, and `llms.txt` lists the files for agents.
- Public weekly galleries on `/gallery` now support sorting by Most recent, Date added (newest), Date added (oldest), and Stack used, plus filtering by partner stack with per week counts and shareable URL query params. Cards display their added and updated dates.
- Admin > Submissions now supports the same stack filter across Review queue, AI ranking, and Judge ranking, adds Date added (newest), Date added (oldest), and Stack used sorts to the Review queue, makes the Built with and Added columns sortable in table view, and shows the Added date in the submission detail panel.
- Mobile headers on `/gallery`, `/submit`, and `/profile` now match the homepage boxed navigation bar inside a bordered terminal panel with 40px inset link boxes and outlined action buttons, keeping desktop unchanged.
- Mobile homepage navigation now sits inside a bordered terminal panel with 40px inset button boxes for Gallery, FAQ, and Community above outlined action buttons, improving contrast and tap targets on phones and keeping desktop unchanged.
- Builders can add a demo video link on `/submit`, with a suggested limit of 3 minutes. It's optional. Gallery cards and public profiles show a play icon and a Video link, and admins can watch YouTube, Vimeo, Loom, Google Drive and direct video files inside Submissions and Winners. Other links open in a new tab.
- The optional app image on `/submit` sits right after the repo link, previews before saving and can be removed. It's the picture on the gallery card.
- Admin > Winners writes a short X post for each picked winner on request: who won, what the app does, and links to the app, code and gallery, with a copy button. "Write missing posts" fills in winners picked earlier. Super admins only, and nothing is posted to X.
- Admin > Winners has a prize checklist for each week and the Grand Prize, one line per prize a partner sends, with the date it was checked off. Super admins edit the list. Lists stay in the database, and judges only see weeks that have a winner. The CSV export gains a "Prizes Still To Send" column.
- `/admin` links to the `/brand` guide and downloads from the sidebar and the account menu. The public site still doesn't link to it.
- Admins can see who voted for what. Each entry lists the judges who voted, when, and any note. Judge ranking shows names on each row, with a switch to hide them, and can show one judge's votes.
- Every pane in `/admin` can be resized by dragging the line between panes, with the keyboard, or with a click: sidebar, lists, record columns, email preview, table drawer and Site stats. Widths are remembered.
- Admin > Submissions has separate AI ranking and Judge ranking tabs beside the review queue. Each numbers the week's entries by its own scores or votes, shows the entry's place in the other ranking, and keeps ties on the same place.
- `/admin` has a new dashboard layout: a sidebar, a split inbox with keyboard shortcuts, a table view, and bottom tabs on phones. Light is the default and dark keeps the midnight colors. Sections, weeks and open entries have their own links, decisions can be undone, and unsaved text survives switching records. Rules are in `DESIGN-ADMIN.md`.
- Site stats moved from the public `/stats` page into `/admin`, in the same design. `analytics:getStats` now answers admins only, and `/stats` links redirect to the admin.
- Week 2 featured prize layout and a super admin preview with scheduled publication and cancellation.
- Super admins get a separate one-time Welcome backfill email card in `/admin` under Email, pre-filled from the welcome email so it can be customized, tested, approved, sent manually in batches of 40, tracked per recipient, and archived after send without pausing welcome auto-send.
- Weekly prize emails can optionally include picked weekly or grand prize winners with links to `/gallery?week=...`, their live app, and GitHub, and `/gallery` opens straight to `?week=` links.
- The gallery shows the selected week's live approved count. Between weeks, the submit page shows the next prize announcement and reopening time in PT and links to the previous gallery without requiring sign-in.
- Super admins can turn on weekly auto-approval for new submissions and edits that pass all checks. Existing pending entries, duplicates and incomplete checks stay in review.

- Every builder has a public profile at `buildbreak.sh/profile/<username>` with their GitHub, X and LinkedIn links and the projects approved for the gallery. Entries in review or not approved never show. Builders set their profile URL, X handle and LinkedIn on `/profile`, and gallery cards link each builder's name to their profile.

- The public gallery now uses nearly the full screen, with larger previews and project initials when a screenshot is missing.

- Super admins get an Email tab in `/admin`: add and approve participant perks, then send a perks email, a welcome email and weekly prize emails through Resend. Each email needs a test and an approval before it can be sent now or scheduled. Nothing sends until the deployment is set to live.
- Signed-in builders see approved participant perks on `/profile`.
- Every email has an unsubscribe link, and bounced or spam-reported addresses are skipped from then on.
- Every email ends with a "Build Break is brought to you by" grid of partner logos, each linked to the partner. The grid follows the homepage partner list.

- Admins can review automated eligibility flags, retry incomplete checks and check older pending entries by week.

- Admins can filter weekly submissions by status and add, edit or search private rejection reasons.

- The homepage shows $20K+ in prizes beside the Build Break wordmark on desktop and mobile.

- Photon joins the Week 1 prizes: $100 in credits for every builder, plus $300 for the winning team. Builders claim the $100 by signing up at app.beta.photon.codes, linked from the Participant credits note and the FAQ.
- Wayne Sutton (Convex) joins the judges. The homepage and agent feeds list judges alphabetically by first name.
- Week 1 includes $100 off Revyl’s Pro plan per organization. Only Daytona and Anchor Browser will send credits to all participants soon.
- Git Cafe is a partner, with its logo, docs and agent guide. versecafe joins the judges. Six months of the Git Cafe Team plan is in the prize lists for Weeks 1 to 5; Weeks 2 to 5 stay closed until their boxes open.
- Links to the Convex Discord community: a Community link in the navbar, a bar at the top of `/gallery`, a line in the homepage How to enter panel, and the community link in `llms.txt`, `llms-full.txt`, `index.md`, and `agent.json`.
- Week 1 prizes include three months of Firecrawl’s Standard plan.
- The Users tab has an Admins only filter that works with search.
- Admins can search signed-in users by name, GitHub username or email with Convex full-text search.
- GitHub and Google sign-in via `@convex-dev/auth` live on `buildbreak.sh`, with header Submit, Log in, and Sign up actions, a weekly project submission form at `/submit` (optional X handle, LinkedIn, screenshot upload, and collapsible teammate section), a private builder profile at `/profile`, a public approved gallery at `/gallery`, and a judge review dashboard at `/admin`.
- AssemblyAI’s ESP32-S3 voice board is a fourth spinning prize, linked to Waveshare, and AssemblyAI’s $100 credit card now links to its sign-up page. On phones the big prizes wrap two by two.
- Added a Docs section above Rules and FAQ. Each partner gets a row with its logo, docs link and agent prompt link. The `llms.txt`, Markdown and JSON feeds list the same links.
- A How to enter panel in the homepage hero, in place of the Sign up for updates form now that Week 1 is live. Three steps: copy one setup prompt for a coding agent, build with Convex and at least one partner, submit by Sunday night. The prompt installs the new Build Break skill from `/skills/buildbreak/`. The skill keeps a public `hackathon.md` build log in the builder's repo and records which partners the app uses, with the files that prove it. It never picks partners for the builder. The partner list in the skill is generated from the homepage partners on each build, and the prompt also appears in `llms.txt`, `llms-full.txt` and `index.md`. The date box now says Started Dec 14.
- The submit form asks which stack the app uses: a checklist of Convex and every partner, with Convex plus at least one partner required. Judges see it in the admin review list, and approved gallery cards show a Built with line. The list follows the homepage partners, so new partners appear without a code change.
- A closed Rules and FAQ toggle below Judges on the homepage, also at `/faq`, with the event rules: who can join, teams of two, how to submit, when weeks unlock and close, prizes, judging and the January 22 winners date. The same questions feed `llms-full.txt` and `agent.json`.
- Added WorkOS’s M5Stack Stopwatch as a third spinning prize, linked to the WorkOS shop. The prize box now opens on its own once a week is live, and big prizes share one row.
- Week 1 prizes show in the homepage prize box once Week 1 unlocks: a keyboard and AirPods you can spin, plus linked partner cards for Mastra, AssemblyAI, Treg, Supermemory, Composio, Daytona and Entire that wrap into new rows.
- Documented the site’s design tokens, component states and event artwork rules in `DESIGN.md`.
- Combined the design guide and component canvas at `/brand`. The guide appears above the event artwork, wordmark, icons and interactive samples. Old `/design` links still work. Removed the standalone HTML canvas.
- Added more space below Partners and a roster of 13 judges with portraits and linked X handles below their names. The Markdown, JSON and LLM feeds include the same handles.
- Added Entire’s white logo to the partner list.

### Changed

- The total number of signups is no longer public. `signups:getSignupCount` is internal, so only the Convex dashboard and CLI can read it. The unused signup count badge is gone.
- Eligibility in Admin > Submissions lists every check in a fixed order with a one-line verdict. A missing `hackathon.md` now flags an entry. A picked partner that isn't found in the code is a gray note and no longer flags the entry or blocks auto-approval. The weekly check button also rechecks pending entries saved under the old rules.
- The approve, reject and winner buttons on a submission in `/admin` sit at the top, under the title, instead of below the entry. They stay in view while the entry scrolls.
- The homepage now says “$20K+ in prizes and cash” and highlights the Monday prize announcement in gold below a larger introduction.

### Fixed

- Saving a submission with a new image now keeps the "Saved" confirmation on screen.
- AI review text no longer cuts off mid-word. New scans keep the full text. Older cut text ends on a whole word with a note to rescan.
- `/admin` on phones: actions no longer sit off the edge, a phone held sideways gets the phone layout, and going back returns to the same place in the list.
- `/admin` accessibility: keyboard focus stays put after saving, deciding or cancelling, hints are linked to their fields, field borders are easier to see, locked buttons say why, and high contrast mode shows what's selected.
- Editing an existing participant perk in Admin > Email now saves cleanly instead of failing validation on extra metadata fields.

- Only super admins can add or remove admins. Other admins still review submissions and pick winners.

- The homepage nav is a filled bar with no outline, brighter Gallery link, a new FAQ link and solid Log in and Sign up buttons. Rules and FAQ is open when the page loads.
- New homepage intro in larger white text, one sentence per line: open during Shipmas and into the new year, a new prize every Monday, over $18,000 in prizes from Convex and partners. The README, page description, social previews and AI feeds use the same text.
- Updated the Open Graph image to match the prize artwork. All four event images use the Build Break wordmark without the Convex logo.
- Event copy now leads with prizes instead of challenges: the hero, week cards ("New prize announced"), signup checkbox, FAQ, README, and the SEO, `llms.txt`, Markdown and JSON feeds say a new prize unlocks each Monday.

- Hid the homepage links to the seven loading pages until their content is ready.

- Temporarily hid the builder count on the signup form.

### Added

- Public `/stats` real time analytics page (Option B: Cobe dotted globe plus split command deck) with mini laptop SVG visitor nodes, Visitors/Pageviews/Bounce rate/Avg. visit tiles, 14 slot stepped bar chart, nine time range filters (`Today` through `All time`), and Top pages, Referrers, AI referrals, and Countries breakdowns (no Revenue, no Devices, no login, no cookies, no PII).
- Conflict free Convex analytics backend (`convex/analytics.ts`, `convex/crons.ts`, `convex/http.ts`, `convex/schema.ts`) using append only `pageViews` inserts, per tab `activeSessions` presence rows, and a single writer minute rollup cron into `hourlyStats` and `dailyStats` ready for Convex S3 Iceberg export.
- Automatic lightweight `PageTracker` (`src/lib/usePageTracker.tsx`, `src/lib/geo.ts`) wired across Build Break routes.

- Navigation above the weekly schedule and FAQ, Rules, and Terms footer links, each with a terminal loading page.

- Official monochrome white Revyl SVG logo (`public/logos/revyl.svg`) and `RevylWhiteLogo` lockup wired into `src/data/site-content.json`, `src/data/partner-tracker.json`, `pg_build_break_partners`, and regenerated SEO/AEO/GEO feeds (10 live logos, 1 `More to be announced` slot, 0 open `+` slots).
- Official monochrome white AssemblyAI SVG logo (`public/logos/assemblyai.svg`) wired into `src/data/site-content.json`, `src/data/partner-tracker.json`, `pg_build_break_partners`, and regenerated SEO/AEO/GEO feeds (9 live logos, 2 open slots).
- Monochrome white confirmed partner SVG logos in `public/logos/` (Convex, WorkOS, Firecrawl, Daytona, Treg, Photon, Composio, Mastra) wired into `src/data/site-content.json`, `src/components/PartnerLogos.tsx`, and regenerated SEO/AEO/GEO feeds.
- Partner pipeline tracker source file (`src/data/partner-tracker.json`) and Threadbear Print generator (`scripts/build-partner-print.mjs`) tracking confirmed, not confirmed (Omnigraph, Resend), and maybe (Exa, AgentMail) companies.
- Multi-size favicon suite (`favicon.ico`, `favicon.svg`, `favicon-32x32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `site.webmanifest`) and a flat 1200x630 Open Graph social preview card (`public/og-image.png`).
- Single source of truth site content file (`src/data/site-content.json`) paired with `scripts/generate-site-artifacts.mjs` so every `npm run build` and Convex static hosting deploy automatically regenerates `index.html` (SEO, Open Graph, Twitter Card, JSON-LD `WebSite`, `Event` with `sponsor` entries, and `FAQPage` structured data), `llms.txt`, `llms-full.txt`, `index.md`, `agent.json`, `robots.txt`, and `sitemap.xml`.
- `npm run deploy:static` shortcut for re-generating artifacts and uploading `dist/` to production Convex static hosting.
- Monochrome white partner logos (`public/logos/*.svg`) for all 8 confirmed Build Break partners (`Convex`, `WorkOS`, `Firecrawl`, `Daytona`, `Treg`, `Photon`, `Composio`, `Mastra`) across two balanced four column rows with three open partner slots plus `Join us: Ping @waynesutton`.
- Borderless right aligned footer linking directly to `/llms.txt` and `/index.md` (`View Markdown`).
- Live custom domain `https://buildbreak.sh` connected through Cloudflare DNS to Convex production (`incredible-lyrebird-592`).

### Changed

- Audited HTML metadata and structured data: removed unrendered `FAQPage` JSON-LD from `index.html` (kept FAQs in `llms-full.txt` and `agent.json`), removed duplicate Convex entry from `Event.sponsor` since Convex is already `Event.organizer`, and added `og:image:type` (`image/png`).
- Added white `More to be announced` label in the first open partner slot on the third row of `src/components/PartnerLogos.tsx`.
- Replaced the Convex partner tile SVG (`public/logos/convex.svg`) with the official monochrome white geometric `convex` wordmark and switched it to render through the shared SVG partner path in `src/components/PartnerLogos.tsx`.
- Expanded landing page partner grid from 7 to 11 slots (3 balanced four column rows: 8 confirmed white partner logos, 3 open slots, and the `@waynesutton` partner CTA) while keeping desktop layout above the fold at 1440x900.
- Updated landing page description copy to match the official five week Build Break announcement.
- Wired `src/App.tsx`, `src/data/schedule.ts`, and `src/data/partners.ts` to read directly from `src/data/site-content.json` so visual page content and machine readable feeds never drift.

## [0.1.0] - 2026-12-06

### Added

- Above the fold Build Break landing page in flat midnight terminal styling matching the event banner, with an inline pixel block `BUILD BREAK` SVG wordmark and ASCII starfield.
- Live countdown timer targeting Monday, December 14, 2026 at 9:00 AM PT (`2026-12-14T09:00:00-08:00`).
- Builder update signup form on the right column collecting name, email, X handle, launch notification consent, and optional partner outreach consent, showing `Thanks. Get your tokens ready.` after submission.
- Five week Build Break schedule band (Dec 14 through Jan 15) and stacked four column rows for monochrome white partner logos starting with Convex plus a `Join us: Ping @waynesutton` link.
- Convex backend schema (`signups` table indexed by `email`), idempotent `signups:submitSignup` mutation, aggregate `signups:getSignupCount` query, and `@convex-dev/static-hosting` component registration in `convex/convex.config.ts` and `convex/staticHosting.ts`.
