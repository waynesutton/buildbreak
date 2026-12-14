# Sign-in and gallery submissions

2026-12-13 · Ready to build · Owner: Wayne

Builders need an account before they can submit to the Build Break gallery. This PRD adds GitHub and Google sign-in with Convex Auth, puts Log in and Sign up on the homepage, adds a gallery submit flow, and adds a profile page that lists each builder's submissions by week.

Week 1 opens Monday, December 14 at 9:00 AM PT, and it stays open until Sunday, December 20 at 11:59 PM PT. Sign-in should be live on `buildbreak.sh` as early in week 1 as it can be. Nobody can submit until it is.

The setup has three owners. **Wayne** signs in, approves and decides. **BrowserBear** is an agent driving the agents' browser (`browserbear --profile agent`) through the GitHub, Google and Convex dashboards. **Coding agent** writes the code and runs the Convex CLI. Every task below names its owner.

## What a builder sees

1. A visitor lands on `buildbreak.sh`. The top right of the page shows **Log in** and **Sign up**.
2. Either button opens the same small chooser: **Continue with GitHub** and **Continue with Google**. Sign up and Log in are the same OAuth flow. The heading copy is the only difference.
3. The builder approves on GitHub or Google and lands back on the homepage, signed in.
4. The Log in and Sign up buttons swap for the builder's avatar and name, plus **Submit**, **Profile** and **Sign out**.
5. **Submit** opens the gallery form for the current week: app name, one-line summary, live URL, public GitHub repo, optional screenshot and optional teammate. One submission per builder per week, editable until that week closes.
6. **Profile** (`/profile`) shows the builder's name, avatar and linked provider, then five week rows. Each row shows that week's submission and its review status, or "No submission yet".
7. `/gallery` is public. Anyone can browse approved submissions by week. Signed-in builders also see **Submit**.

The existing email signup form on the homepage stays as it is. It collects launch alerts and doesn't need an account.

## Decisions

Settled on December 11 and 13. The submission rules come from the "Build Break – Planning" doc as read on December 13.

| Decision | Choice | Why |
|---|---|---|
| Auth library | Convex Auth v2 (`@convex-dev/auth` 2.1.0, `setupConvexAuth`) | The docs mark it the stable release. It runs inside the Convex deployment, so there's no third-party auth bill or dashboard. It needs `convex` 1.48 or newer. The repo has 1.51.1. |
| Providers | GitHub and Google only | What Wayne asked for. Builders already have one of the two. |
| Dev and prod | Separate OAuth apps per environment for both providers | Each Convex deployment has its own callback host. A GitHub OAuth app takes one callback URL, so dev and prod can't share one. |
| Prod callback host | `https://buildbreak.sh` (Wayne, Dec 13) | Builders return through the event's own domain. It needs the prod `CONVEX_SITE_URL` override set before the prod OAuth apps exist. Changing it later signs every builder out. |
| Who moves secrets | BrowserBear (Wayne, Dec 13) | `browserbear secret` writes a key from the page to a private file and prints only its length and last 4 characters. `npx convex env set NAME --from-file` reads it from there. The value never enters a chat, a screenshot or a command. |
| Submissions per week | One per person or team per week, editable until the week closes | Planning doc FAQ. The same app can be entered again in a later week. |
| Required fields | Live URL and public GitHub repo | Planning doc. The build log lives in the repo, so the form reminds builders to add one. It isn't a separate field. |
| Teams | Solo or a team of two | Planning doc. One builder submits and can name one teammate. |
| Week close times | Weeks 1 to 4: Sunday 11:59 PM PT. Week 5: Friday, January 15, 2027, 5:00 PM PT | Planning doc FAQ. |
| Gallery approval | New and edited submissions are `pending`. Only `approved` ones show in `/gallery` | Planning doc: approved projects show in the gallery. Default for launch: Wayne or a judge approves by running an internal mutation from the Convex dashboard. A review screen is out of scope. |
| Profile visibility | `/profile` is private to the signed-in builder | Public builder pages can come later. |
| Account linking | GitHub and Google sign-ins with the same email stay separate accounts | Not worth the risk before launch. |

## Environments

Both deployments live in the Convex project `waynesutton:buildbreak-701e4`.

| | Dev | Prod |
|---|---|---|
| Deployment | `giant-penguin-862` | `incredible-lyrebird-592` |
| Cloud URL | https://giant-penguin-862.convex.cloud | https://incredible-lyrebird-592.convex.cloud |
| `CONVEX_SITE_URL` | https://giant-penguin-862.convex.site | https://incredible-lyrebird-592.convex.site today. Task 12 overrides it to https://buildbreak.sh |
| Site the builder uses | http://localhost:5173 | https://buildbreak.sh |
| `SITE_URL` env var | `http://localhost:5173` | `https://buildbreak.sh` |
| GitHub OAuth app | Build Break (dev) | Build Break |
| GitHub callback URL | https://giant-penguin-862.convex.site/oauth/github/callback | https://buildbreak.sh/oauth/github/callback |
| Google OAuth client | Build Break web (dev) | Build Break web |
| Google redirect URIs | https://giant-penguin-862.convex.site/oauth/google/callback | https://buildbreak.sh/oauth/google/callback, plus https://incredible-lyrebird-592.convex.site/oauth/google/callback as the rollback |
| Google JavaScript origin | http://localhost:5173 | https://buildbreak.sh |
| Env vars to set | `AUTH_GITHUB_CLIENT_ID`, `AUTH_GITHUB_CLIENT_SECRET`, `AUTH_GOOGLE_CLIENT_ID`, `AUTH_GOOGLE_CLIENT_SECRET`, `SITE_URL` | Same five names, prod values |

### The prod callback host

The callback host is whatever the deployment's `CONVEX_SITE_URL` resolves to. Convex's custom domains page says overriding it changes the redirect URLs and the token issuer for Convex Auth.

Checked on December 11 and 13: prod returns `https://incredible-lyrebird-592.convex.site`. `buildbreak.sh` is attached as a custom domain but isn't the override yet.

Task 12 sets the override in the Convex dashboard: prod deployment > Settings > URL and Deploy Key > Override Environment Variables > `CONVEX_SITE_URL` = `https://buildbreak.sh`. Static hosting reads only the path of that value (`getMountPrefix` in `@convex-dev/static-hosting`), so the live site should keep serving. That comes from reading the code and isn't tested. Task 12 checks the homepage, `/api/geo` and `/stats` straight after, and removes the override if any of them break.

If the override ever has to come off, Google still works through the rollback URI. GitHub takes one callback URL, so its prod app needs the callback edited to the `.convex.site` host.

## How it fits this codebase

### Routing with static hosting

`convex/convex.config.ts` runs `@convex-dev/static-hosting` in component-owned root mode. The static site owns `/`, and every route in `convex/http.ts` moves under `/api` (that's why the geo endpoint is `/api/geo`).

Convex Auth's OAuth methods don't go through `convex/http.ts`. Each provider is its own component, mounted with its own `httpPrefix` (`/oauth/github`, `/oauth/google`). A component sees a `CONVEX_SITE_URL` that includes its own mount prefix, so the callback path stays `/oauth/github/callback` whatever the app prefix is.

Two things still need proof on a live deployment:

1. **The static site could catch `/oauth/...` first.** Baseline on December 11: `https://giant-penguin-862.convex.site/oauth/github/callback` returns `404 Not Found` as plain text, because dev has no static site uploaded. Prod returns the Build Break `index.html` for the same path. Task 9 passes when the dev response is no longer that plain 404, which shows the auth component answered. Checking for "not `index.html`" isn't enough on dev. If the static site still wins, fall back to app-owned root routing as the static hosting README describes ("Keep existing HTTP routes at the root"), and keep `/api/geo` working by registering it at that exact path.
2. **The `/api` prefix could split the token issuer.** App code may see a `CONVEX_SITE_URL` ending in `/api`. If the side that signs tokens and the side that checks them read different values, a builder comes back from GitHub signed out and sees no error. Task 9 also signs in once on dev and confirms `isAuthenticated` turns true. If it doesn't, compare the `iss` claim of the access token with the provider domain in `auth.config.ts` before trying anything else.

### Files the coding agent writes

Read `convex/_generated/ai/guidelines.md` first, as `CLAUDE.md` says. Then follow https://docs.convex.dev/auth/convex-auth/getting-started.md and https://docs.convex.dev/auth/convex-auth/methods/oauth.md. The snippets below summarize those pages as read on December 11. Copy exact imports and names from the docs, not from here.

Don't write code from the older Convex Auth API: no `convexAuth({ providers })`, no `auth.addHttpRoutes`, no `authTables`, no `JWT_PRIVATE_KEY` or `JWKS`, no `npx @convex-dev/auth` wizard.

**`package.json`**: add `@convex-dev/auth`. Wayne approves the install (task 2).

**`vite.config.ts`**: add `server: { port: 5173, strictPort: true }`. The dev `SITE_URL` and the Google origin both name port 5173. On December 11 another project held that port, and Vite would have moved to 5174 without saying why sign-in bounced.

**`convex/convex.config.ts`**: keep static hosting. Add the auth core and one component per provider, and declare the env vars.

```ts
const app = defineApp({
  httpPrefix: "/api",
  env: {
    AUTH_GITHUB_CLIENT_ID: v.string(),
    AUTH_GITHUB_CLIENT_SECRET: v.string(),
    AUTH_GOOGLE_CLIENT_ID: v.string(),
    AUTH_GOOGLE_CLIENT_SECRET: v.string(),
    SITE_URL: v.optional(v.string()),
  },
});
app.use(staticHosting, { httpPrefix: "/" });
app.use(auth);
app.use(authGithub, {
  httpPrefix: "/oauth/github",
  env: {
    CLIENT_ID: app.env.AUTH_GITHUB_CLIENT_ID,
    CLIENT_SECRET: app.env.AUTH_GITHUB_CLIENT_SECRET,
  },
});
app.use(authGoogle, {
  httpPrefix: "/oauth/google",
  env: {
    CLIENT_ID: app.env.AUTH_GOOGLE_CLIENT_ID,
    CLIENT_SECRET: app.env.AUTH_GOOGLE_CLIENT_SECRET,
  },
});
```

Required `v.string()` env vars mean a push fails until they're set. That's on purpose: prod can't deploy half-configured. It also fixes the order of the task list. Secrets go on a deployment before code that reads them gets pushed there.

**`convex/auth.config.ts`**: `providers: [convexAuthProvider()]`. Without this file the app stays signed out and shows no error.

**`convex/auth.ts`**: `setupConvexAuth`, then `setupGithub` and `setupGoogle`, each with `allowedRedirectOrigins: [SITE_URL]` and `.attachUserCallbacks({ createUser: internal.users.createUser })`. Export `signOut`, `refreshSession`, `isAuthenticated`, `startSignInWithGithub`, `completeSignInWithGithub`, `startSignInWithGoogle` and `completeSignInWithGoogle`.

**`convex/users.ts`**: one `createUser` internal mutation. Its `method` arg is a union of `{ name: "github", profile: vGithubProfile }` and `{ name: "google", profile: vGoogleProfile }`. Copy only the fields the gallery shows into the `users` row. Add a `me` query that returns the signed-in builder's public fields, or `null`.

**`convex/schema.ts`**: add two tables. Leave the existing tables alone.

```ts
users: defineTable({
  name: v.string(),
  avatarUrl: v.optional(v.string()),
  githubLogin: v.optional(v.string()),
  provider: v.union(v.literal("github"), v.literal("google")),
  createdAt: v.number(),
}),

submissions: defineTable({
  userId: v.id("users"),
  weekId: v.string(), // "week-1" ... "week-5", from site-content.json
  title: v.string(),
  summary: v.string(),
  demoUrl: v.string(),
  repoUrl: v.string(), // public GitHub repo, required
  screenshotId: v.optional(v.id("_storage")),
  teammate: v.optional(v.string()), // one X or GitHub handle: teams are two people max
  status: v.union(
    v.literal("pending"),
    v.literal("approved"),
    v.literal("rejected"),
  ),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_userId_and_weekId", ["userId", "weekId"])
  .index("by_weekId_and_status", ["weekId", "status"]),
```

The `users` table doesn't store email. Convex Auth already holds the verified email inside its own components. Keeping it out of app tables means no public query can leak it by mistake.

**`convex/submissions.ts`**:

- `generateUploadUrl` mutation. Signed-in builders only.
- `upsertMySubmission` mutation. Reads the caller from `getAuthUserId(ctx)`, never from args. Checks the week is open server-side using week windows that live in Convex code, not the browser clock. Validates lengths, that the live URL is `https://`, and that the repo URL is `https://github.com/<owner>/<repo>`. Checks the screenshot is an image under 5 MB. Every save sets `status` to `pending`, so an edit after approval goes back to review.
- `setStatus` internal mutation. Takes a submission id and a status. Run from the Convex dashboard by Wayne or a judge. Never exposed to the browser.
- `listByWeek` public query. Returns `approved` cards only, with title, summary, URLs, screenshot URL, builder name, avatar, GitHub login and teammate. Uses `.take()` with a limit, never an unbounded `.collect()`.
- `mySubmissions` query. The signed-in builder's own submissions with their status, keyed by week, for `/profile`.

**`src/main.tsx`**: swap `ConvexProvider` for `ConvexAuthProvider` from `@convex-dev/auth/react`, passing `api.auth.refreshSession`, `api.auth.signOut` and `api.auth.isAuthenticated`. Keep the no-Convex fallback.

**`src/components/AuthBar.tsx`** (new): Log in and Sign up buttons, the provider chooser (`useSignInWithGithub(api.auth)`, `useSignInWithGoogle(api.auth)`), and the signed-in state. Show `useOauth().flowError` as one plain line when a sign-in fails or the builder cancels. Gate the UI with `AuthLoading`, `Authenticated` and `Unauthenticated`. Matches the terminal palette in `src/styles/tokens.css`. No gradients.

**`src/components/ProfilePage.tsx`** and **`src/components/GalleryPage.tsx`** (new), routed in `src/App.tsx` next to `/stats`. `/login` redirects to `/` with the chooser open. `/gallery` stops showing the loading placeholder.

**`src/lib/convexApi.ts`**: add typed references for the new functions, matching the existing pattern.

**`scripts/generate-site-artifacts.mjs` and `src/data/site-content.json`**: add `/gallery` to the sitemap. Leave `/profile` out of the sitemap and add it to `robots.txt` as disallowed.

## Icons and branding

The OAuth apps reuse files that already ship in `public/`. Nothing new needs drawing.

| Where | File | Notes |
|---|---|---|
| GitHub OAuth app logo (both apps) | `public/icon-512.png` | Optional. GitHub shows it on the authorize screen. |
| Google consent screen logo | `public/icon-512.png`, resized to 120x120 | **Skip at launch.** Google may require brand verification once a logo is added, and that can take days. Add it after launch. [?] Confirm against Google's current verification rules. |
| Homepage avatar fallback | `public/favicon.svg` | Shown when a provider returns no avatar. |
| App name on both consent screens | `Build Break` | Same name the site uses. |
| Privacy policy (Google consent screen) | https://www.convex.dev/legal/privacy | Convex hosts the event, so builders sign in under Convex's policies. |
| Terms of service (Google consent screen) | https://www.convex.dev/legal/tos | Legal index: https://www.convex.dev/legal |
| App description (GitHub) | "Sign in to submit your Build Break project to the gallery." | |

## Security rules

Every agent and every task follows these. They're also the checklist for task 16.

1. **No secret value ever lands in the repo, a chat, a print, a screenshot or a shell command.** A client secret moves one way only: page, to `browserbear secret --to <file>`, to `npx convex env set NAME --from-file <file>`, then the file is deleted. The files live in `~/.buildbreak-secrets/`, outside the repo. No `.env` file holds them. `npx convex env set` is never run with a secret value typed in the command.
2. **Once a secret is on a page, the only BrowserBear command allowed on that tab is `secret`.** No `snap`, `read`, `shot` or `eval` that returns text until the page no longer shows it. GitHub and Google client secrets aren't in a format BrowserBear blanks by itself.
3. **`npx convex env list` is never run with values shown** after the secrets are set. Check names only.
4. **Client IDs aren't secret, but they stay out of the public repo anyway.** They live only in Convex env vars.
5. **No `VITE_` variable holds anything sensitive.** Vite inlines every `VITE_` variable into the public bundle.
6. **This repo is public** (github.com/waynesutton/buildbreak). The BrowserBear runbook names Wayne's accounts, so it lives at `prds/private/auth-browserbear-runbook.md`, which is gitignored. Before any commit, run `git status` and confirm nothing under `prds/private/` is staged.
7. **Wayne does every sign-in.** Passwords, 2FA codes and GitHub's confirm-access prompt go through `browserbear handoff` or a Touch ID fill from 1Password. The agent never sees them.
8. **Narrow scopes.** GitHub: the component's defaults only, no repo access. Google: `openid`, `email` and `profile` only. Those are non-sensitive scopes, so Google doesn't require app verification for them.
9. **Exact redirect allowlists.** `allowedRedirectOrigins` is `[SITE_URL]`, nothing wider. No wildcard or `localhost` entry on prod.
10. **Identity comes from the session, never from args.** Every submission mutation calls `getAuthUserId(ctx)` and refuses when it's `null`. No mutation takes a `userId` argument.
11. **Public queries return public fields only.** `listByWeek` never returns email, provider IDs, storage IDs, or submissions that aren't approved.
12. **Uploads are gated.** `generateUploadUrl` requires sign-in. The save mutation checks content type and size, and drops the file if the check fails.
13. **Prod gets fresh credentials.** The prod OAuth apps are separate from dev. If any secret shows up anywhere it shouldn't, BrowserBear regenerates it at the provider and resets the Convex env var the same day, and tells Wayne.
14. **Run the security checks before prod.** The coding agent runs the `builder-sec-check` and `convex-authz` skills against the branch before task 18.

## Task list

Chronological. Owners: **Wayne**, **BrowserBear**, **Coding agent**. The step-by-step commands for the BrowserBear tasks are in `prds/private/auth-browserbear-runbook.md`.

### Done

- [x] Convex dev deployment `giant-penguin-862` and prod deployment `incredible-lyrebird-592` in project `buildbreak-701e4`. (Coding agent, 2026-12-06)
- [x] Prod static hosting live at `buildbreak.sh`, with `www` redirecting to the apex. (Coding agent and Wayne, 2026-12-06)
- [x] Favicons, `icon-512.png` and the 1200x630 Open Graph card ship in `public/`. (Coding agent, 2026-12-06)
- [x] `/login` and `/gallery` routes exist as loading placeholders, with their nav links commented out. (Coding agent, 2026-12-07)
- [x] This PRD and the private runbook. (Coding agent, 2026-12-08)
- [x] Read the prod `CONVEX_SITE_URL`: `https://incredible-lyrebird-592.convex.site`, no override. (Coding agent, 2026-12-11)
- [x] Checked the plan against the Convex Auth v2 docs, the Convex CLI and BrowserBear. (Coding agent, 2026-12-11)
- [x] Decided: prod callbacks on `buildbreak.sh`, BrowserBear moves the secrets. (Wayne, 2026-12-13)
- [x] Matched submission rules to the planning doc. (Coding agent, 2026-12-13)

### To do

| # | Task | Owner | Status |
|---|---|---|---|
| 1 | Sign in to GitHub, Google Cloud and the Convex dashboard in the agents' browser. BrowserBear opens each page and hands it over. | Wayne | Done 2026-12-13 |
| 2 | Approve installing `@convex-dev/auth`. | Wayne | Done 2026-12-13 |
| 3 | Create GitHub OAuth app **Build Break (dev)** with the dev homepage and callback URL. Upload `icon-512.png`. Generate the client secret and move it and the client ID into the dev deployment. | BrowserBear | Done 2026-12-13 |
| 4 | In Google Cloud, create or pick the project `buildbreak`. Set up the consent screen: External, app name Build Break, scopes `openid` `email` `profile`, no logo, the Convex privacy and terms links, authorized domains `buildbreak.sh` and `convex.dev`. Create web client **Build Break web (dev)** and move its ID and secret into the dev deployment. | BrowserBear | Done 2026-12-13 |
| 5 | Set `SITE_URL` to `http://localhost:5173` on dev. Check all five names exist with `npx convex env list`, names only. | Coding agent | Done 2026-12-13 |
| 6 | Install `@convex-dev/auth`. Pin the Vite port. | Coding agent | Done 2026-12-13 |
| 7 | Build the backend: config, `auth.config.ts`, `auth.ts`, `users.ts`, schema, `submissions.ts`. Push to dev with `npx convex dev --once`. | Coding agent | Done 2026-12-13 |
| 8 | Build the frontend: `ConvexAuthProvider`, `AuthBar` on the homepage, `/gallery`, `/profile`, `/login` redirect, sitemap and robots updates. Run typecheck and build. | Coding agent | Done 2026-12-13 |
| 9 | Prove the routing on dev. The callback path no longer returns the plain `404 Not Found`. Then sign in on localhost with GitHub and with Google in the agents' browser and confirm the session holds after a reload. | Coding agent and BrowserBear | Done 2026-12-13 |
| 10 | Test the flow on localhost: submit for week 1, edit it, see it `pending` on `/profile`, approve it with `setStatus`, see it in `/gallery`, sign out. | BrowserBear | Done 2026-12-13 |
| 11 | Look at localhost and say go for prod. | Wayne | Done 2026-12-14 |
| 12 | Set the prod `CONVEX_SITE_URL` override to `https://buildbreak.sh` in the Convex dashboard. Confirm with `npx convex env get CONVEX_SITE_URL --prod`, then check the homepage, `/api/geo` and `/stats`. Remove the override if any of them break. | BrowserBear | Done 2026-12-14 |
| 13 | Create GitHub OAuth app **Build Break** with homepage `https://buildbreak.sh` and callback `https://buildbreak.sh/oauth/github/callback`. Upload `icon-512.png`. Move its ID and secret into prod. | BrowserBear | Done 2026-12-14 |
| 14 | Create Google web client **Build Break web** with origin `https://buildbreak.sh` and both prod redirect URIs. Move its ID and secret into prod. | BrowserBear | Done 2026-12-14 |
| 15 | Set `SITE_URL` to `https://buildbreak.sh` and `ADMIN_EMAILS` on prod. Check all five names exist. Delete `~/.buildbreak-secrets/`. | Coding agent | Done 2026-12-14 |
| 16 | Run the security checklist above, plus `builder-sec-check` and `convex-authz`. Fix anything they find. | Coding agent | Done 2026-12-14 |
| 17 | Move the Google consent screen from Testing to In production. Left in Testing, only listed test users can sign in. If Google asks for verification, stop and tell Wayne what it lists. | BrowserBear | Done 2026-12-14 |
| 18 | Run `git status`, then `npm run deploy` (Convex deploy plus static upload). The deploy guard skill announces the target first. Wayne's go in task 11 covers this deploy. | Coding agent | Done 2026-12-14 |
| 19 | Sign in on `buildbreak.sh` with both providers. Submit a test entry to week 1, approve it, see it in `/gallery`, then delete it. | BrowserBear, Wayne spot-checks | Done 2026-12-14 |
| 20 | Uncomment the Gallery nav link if Wayne wants it visible. Update `task.md`, `changelog.md` and `files.md`. Draft the commit. Commit and push only when Wayne says so. | Coding agent | Done 2026-12-14 |

### Notes from the dev run (2026-12-13)

- GitHub app id `4111826`. Google Cloud project `buildbreak-517701`, under the convex.dev organization.
- Routing proof: the dev callback paths went from a plain `404 Not Found` to the auth component's `400 This sign-in link is invalid`. The `/api` prefix didn't split the token issuer: both providers sign in and hold after a reload.
- Google shows the callback host as the app name (`giant-penguin-862.convex.site` on dev). That confirms the `buildbreak.sh` override in task 12 is worth doing.
- `npx convex env set NAME --from-file` keeps the file's trailing newline in the value. Pipe it instead: `tr -d '\n' < file | npx convex env set NAME`.
- GitHub's new-app form now ticks "Expire user access tokens" by default. Left on, and sign-in works.
- `TEST_OPEN_WEEK=week-1` is set on dev so the form opens before the event starts. Never set it on prod.
- The form lives at `/submit`, which is disallowed in `robots.txt` with `/profile`.
- Until the prod deploy in task 18, don't run `npm run deploy:static`: it would ship the sign-in buttons to a backend that doesn't have auth yet.

## Admin section (added 2026-12-13)

Wayne asked for an admin profile, a list of signed-in users, a way to make judges admins, and a way to pick winners. Built and tested on dev.

- **Who is an admin.** `users.isAdmin`. Two bootstrap addresses live in the `ADMIN_EMAILS` env var (comma-separated), not in this repo. An account becomes an admin when it signs in with one of them and the provider says the email is verified. Existing accounts are picked up on their next sign-in through the `onSignIn` callback.
- **Email storage.** Emails go in a separate `userContacts` table, never on the `users` row. Only functions in `convex/admin.ts` read it, so the public gallery queries still can't return an address.
- **`/admin` page** (`src/components/AdminPage.tsx`), linked from the sign-in bar and the profile for admins only. Disallowed in `robots.txt`.
  - Submissions tab: every submission for a week in any status, with Approve, Reject, Back to review, Pick as weekly winner and Pick for grand prize.
  - Users tab: everyone who has signed in, with provider, GitHub login, email and join date, plus Make admin and Remove admin.
- **Rules on the server** (`convex/admin.ts`). Every function calls `requireAdmin` first. An admin can't remove their own access. A submission has to be approved before it can win. One weekly winner per week and one grand prize winner overall: picking a new one clears the old one. Winner picks are admin-only, and no public query returns them.
- **Still to do on prod:** set `ADMIN_EMAILS` on `incredible-lyrebird-592` before the deploy (add to task 15).

## Verification

The feature ships when all of these pass on prod:

- GitHub and Google sign-in both return to `https://buildbreak.sh` signed in, and a reload keeps the session.
- Canceling on the provider page shows one plain error line, not a blank page.
- A signed-out request to `upsertMySubmission` fails.
- A submission saved after its week closes fails on the server, even if the browser clock is wrong.
- A `pending` submission doesn't appear in `listByWeek`. An approved one does.
- `listByWeek` responses contain no email addresses.
- A signed-out or non-admin call to any `admin:` function fails, and `/admin` shows no data to a non-admin.
- Both bootstrap admin accounts see the Admin link after signing in.
- `/api/geo`, `/stats`, `/llms.txt` and the homepage signup form still work.
- `git ls-files prds/private` prints nothing.
- No secret appears in the repo, the built `dist/` bundle or the thread, and `~/.buildbreak-secrets/` is gone.

## Open questions

- Who approves submissions day to day, Wayne or Sara Natour, and how fast? Until a review screen exists, approval is one mutation run from the Convex dashboard.
- Can a builder submit late for a past week? Default: no.
- Should the gallery show anything before the first approved submission, or keep the loading line until then?
- Does Wayne's convex.dev Google account have permission to create projects in the convex.dev Google Cloud organization? If the create page shows the org and blocks him, a Convex Google Workspace admin grants Project Creator, or the project goes under No organization if the org allows it.
- What Google's sign-in screen shows for an app with no verified logo: the app name or the callback domain. Either way it reads `buildbreak.sh` or Build Break after task 12. Not confirmed.

## Out of scope

- Voting, judging and winners.
- A review screen for judges.
- Public builder pages (`/u/<login>`).
- Linking the new accounts to the existing email signup rows.
- Email sign-in, passkeys or other providers.

## Changes before go-live (added 2026-12-14)

Built and tested on dev after the localhost review. Not on prod.

- **Submit in the header for everyone.** Signed out, it opens the chooser titled "Log in or sign up to submit" and sign-in returns to `/submit`. Signed in, it opens `/submit`.
- **Gallery waiting message.** A week with no approved projects shows "Week N projects are in review" with a Submit button. A week that hasn't opened shows its open time in PT.
- **Submit form fields.** Added the builder's X handle and LinkedIn profile, both optional. The teammate section is a toggle that starts closed, and opens by itself when a teammate is already saved. It takes a name, email, X handle and LinkedIn profile, one teammate max. A pasted x.com link is reduced to the handle. LinkedIn has to be a `linkedin.com/in/` profile link.
- **What's public.** Gallery cards show names and X handles. LinkedIn links, the sign-in email and the teammate's email are returned only by the admin functions. The builder also gets their own entry back to edit.
- **File picker.** The screenshot input uses the site button style, not the browser default.
- **Edits clear winner picks.** Saving an edit sends the entry back to review and clears a weekly or grand pick, since a pick needs an approved entry.
- **Admin row.** Shows the builder's name, sign-in email, GitHub login, X and LinkedIn, plus the teammate's name and links.
