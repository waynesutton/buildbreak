# Build Break

Build Break is a five-week virtual build event, open to builders everywhere. Each Monday a new prize unlocks. Built with our partners. Stay tuned for more information. This repo is the site at [buildbreak.sh](https://buildbreak.sh).

## How the event works

A new prize unlocks every Monday at 9:00 AM PT. Build anything you like with Convex and the Build Break partner stack, solo or in a team of two.

You submit one app per week, with a live URL and a public GitHub repo, and you can edit it until that week closes. Enter every week or just the ones that grab you. Each week has one winner, and there's a Grand Prize at the end. A weekly winner can still win it.

| Week | Dates | Closes |
| --- | --- | --- |
| 1 | Dec 14 to 20 | Sunday, 11:59 PM PT |
| 2 | Dec 21 to 27 | Sunday, 11:59 PM PT |
| 3 | Dec 28 to Jan 3 | Sunday, 11:59 PM PT |
| 4 | Jan 4 to 10 | Sunday, 11:59 PM PT |
| 5 | Jan 11 to 15 | Friday, 5:00 PM PT |

The first prize unlocks Monday, December 14 at 9:00 AM PT. Winners are announced Friday, January 22, 2027.

## What's in this repo

A single-page React app with a launch countdown, the weekly schedule, and a signup form. Signups are stored in Convex, and the built frontend is served from Convex too, using `@convex-dev/static-hosting`. No separate hosting provider.

Stack: React 19, Vite, TypeScript, Convex.

```
convex/        schema, signup mutation and count query, static hosting routes
src/           React app (components, data, styles)
src/data/      site-content.json, the source of truth for copy, dates and FAQs
scripts/       build-time generator for SEO and agent-readable files
public/        icons, Open Graph image, generated llms.txt, sitemap, feeds
```

## Getting started

You need Node 20+ and a Convex account.

```bash
git clone https://github.com/waynesutton/buildbreak.git
cd buildbreak
npm install
npx convex dev
```

`npx convex dev` creates a dev deployment, writes `CONVEX_DEPLOYMENT` and `VITE_CONVEX_URL` to `.env.local`, and keeps your functions in sync. Leave it running, then start the frontend in a second terminal:

```bash
npm run dev
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Regenerates site files, then starts Vite |
| `npm run build` | Regenerates site files, type checks, builds to `dist/` |
| `npm run typecheck` | Runs `tsc` without emitting |
| `npm run deploy` | Deploys Convex functions to prod, then uploads the frontend |
| `npm run deploy:static` | Uploads the frontend only, for copy and UI changes |

## Environment variables

| Variable | When you need it | Purpose |
| --- | --- | --- |
| `CONVEX_DEPLOYMENT` | Local dev | Set by `npx convex dev`. Links the repo to your dev deployment |
| `VITE_CONVEX_URL` | Local dev and prod | Set by `npx convex dev`, injected by `npm run deploy` |
| `CONVEX_DEPLOY_KEY` | CI only | Deploys to prod without `npx convex login` |
| `STATIC_HOSTING_BASE_PATH` | Sub-path hosting only | Defaults to `/` |

`.env.example` lists them all. `.env.local` is gitignored, so keep it that way.

## Editing content

All copy, dates, the schedule and FAQs live in `src/data/site-content.json`. Change it there and the page and every machine-readable file stay in sync.

Add approved entries to `judges` in that file. Each entry has a `name` and `company`. Set `xHandle` to the judge’s personal X username without `@` to link their profile below their name. For `photo`, put approved portraits in `public/judges/` and use paths starting with `/judges/`. A missing photo shows a pixel character. Use `null` for `name` only for an announced seat awaiting a name.

An empty roster hides Judges in production. For local review, put a draft array in `src/data/judges-preview/roster.json` with photos in the same folder. Use paths starting with `/src/data/judges-preview/`. Vite shows the draft in development only when the approved list is empty. Git ignores this folder.

Each `dev`, `build` and deploy runs `scripts/generate-site-artifacts.mjs`, which rewrites:

- `index.html` meta tags, Open Graph, and JSON-LD (`WebSite`, `Event`, `FAQPage`)
- `/llms.txt` and `/llms-full.txt`
- `/index.md`, a Markdown copy of the page
- `/agent.json`, a JSON feed for agents
- `/robots.txt` and `/sitemap.xml`

Then ship it:

```bash
npm run deploy:static
```

## Deploying

```bash
npx convex login
npm run deploy
```

This pushes the schema and functions to your production deployment and uploads `dist/` to Convex static hosting. The site is then live at `https://<your-prod-deployment>.convex.site`. To use your own domain, add it under Custom Domains in the Convex dashboard and point a CNAME at `convex.domains`.
