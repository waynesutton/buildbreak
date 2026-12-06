# Build Break landing page and static hosting setup

## Problem

Build Break launches Monday, December 14, 2026 at 9:00 AM PT and runs through January 15, 2027. We need a single screen landing page at `buildbreak.sh` that matches the retro terminal banner visual identity, counts down live to launch, collects builder signups in Convex, displays the five week challenge schedule, and leaves structured rows for white partner logos above the fold.

## Layout and functional scope

### Above the fold layout (desktop 1280x800 and 1440x900)

1. **Top left hero**:
   * Crisp layered pixel block `BUILD BREAK` SVG wordmark matching the reference banner (`#00E000` fill with `#088018` and `#085016` stepped wireframe echoes).
   * Date and live countdown strip: `December 14 - January 15 _` with live ticking `DDd HHh MMm SSs` countdown to `2026-12-14T09:00:00-08:00` (9:00 AM PT) in `#F9F964`.
   * Concise overview explaining Build Break: five week virtual winter build event from Convex, new challenge each Monday, ship one app per week solo or in teams of up to four, live public gallery, weekly winners and Grand Prize.
2. **Top right signup form**:
   * Fields: Name, Email, X / Twitter `@handle`.
   * Checkboxes: launch and weekly challenge notifications checkbox, plus `I am happy to hear from partners`.
   * Primary submit button storing the signup in Convex (`signups:submitSignup`).
   * Post submit state: replaces the form with `Thanks. Get your tokens ready.` and a clean summary showing the registered handle and option to update details.
3. **Middle full width schedule band**:
   * Five equal columns on desktop matching the banner:
     * `*` Week 1 | Dec 14-20 | New challenge
     * `*` Week 2 | Dec 21-27 | New challenge
     * `*` Week 3 | Dec 28-Jan 3 | New challenge
     * `*` Week 4 | Jan 4-10 | New challenge
     * `**` Week 5 | Jan 11-15 | Build anything (highlighted in `#F9F964`)
4. **Bottom partner logo grid (above the fold)**:
   * Four column rows styled for monochrome white partner logos.
   * Slot 1 renders the white Convex logo (`convex.dev`).
   * Remaining slots cleanly hold space for announced weekly partners from `src/data/partners.ts`, plus the `Join us: Ping @waynesutton` CTA linking to `https://x.com/waynesutton`.

## Design system decisions

* **Color world**: Flat `#0F0F23` midnight terminal canvas, `#14142E` subtle surface panels, `#0A0A1A` recessed form inputs, `#00E000` neon terminal green, `#088018` and `#085016` stepped wireframe echoes, `#F9F964` retro star gold, four level cool ink scale (`#ECECF4`, `#BCBCCC`, `#8585A8`, `#64648E`). Zero gradients anywhere.
* **Depth**: Borders only (`1px` subtle cool indigo dividers, `#00E000` focus rings).
* **Typography**: `JetBrains Mono` for terminal labels, countdown digits (`tabular-nums`), dates, and inputs paired with `IBM Plex Sans` for body copy.
* **Signature**: Layered pixel block `BUILD BREAK` SVG lockup, live countdown terminal bar with blinking `_` cursor, subtle static ASCII pixel starfield (`+`, `*`, `.`), and compact above the fold framing.

## Backend and static hosting architecture

* **Static hosting**: `@convex-dev/static-hosting` (`0.2.2`) registered in `convex/convex.config.ts` with `defineApp({ httpPrefix: "/api" })` and `app.use(staticHosting, { httpPrefix: "/" })`.
* **Deployment updates**: `convex/staticHosting.ts` re exports `getCurrentDeployment` via `exposeDeploymentQuery(components.staticHosting)`.
* **Database schema**: `convex/schema.ts` defines `signups` (`name`, `email`, `twitterHandle`, `notifyUpdates`, `partnerOptIn`, `createdAt`) with `.index("by_email", ["email"])`.
* **Functions**: `convex/signups.ts` defines public `submitSignup` mutation (idempotent upsert by normalized email, strict argument and return validators) and public `getSignupCount` aggregate query (no PII exposed).
* **Local preview before Convex link**: Frontend checks `VITE_CONVEX_URL` (or `getConvexUrl()` on `.convex.site`); when connected, writes directly to Convex in real time; when unlinked locally, shows a clean setup prompt instead of crashing.

## Environment variables

* `VITE_CONVEX_URL`: Frontend Convex deployment URL (written automatically to `.env.local` by `npx convex dev` and injected automatically during `npm run deploy`).
* `CONVEX_DEPLOYMENT`: Active dev deployment identifier (written automatically to `.env.local` by `npx convex dev`).
* `CONVEX_DEPLOY_KEY` (optional): Required only for non interactive CI/CD production deploys.

## Verification plan

1. `npm install` succeeds cleanly with `@convex-dev/static-hosting` and `convex`.
2. `npm run typecheck` and `npm run build` pass with zero errors.
3. Headless browser check renders the built site at `1440x900` and `1280x800`, confirming zero console errors, live countdown ticking, form submission state displaying `Thanks. Get your tokens ready.`, and all four sections fitting cleanly above the fold.
4. `npx convex dev` connection and `npm run deploy` handed off cleanly to Wayne.
