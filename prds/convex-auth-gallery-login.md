# Sign-in and gallery submissions

2026-12-08 · Draft · Owner: Wayne

Builders need an account before they can submit to the Build Break gallery. This PRD adds GitHub and Google sign-in with Convex Auth, puts Log in and Sign up on the homepage, adds a gallery submit flow, and adds a profile page that lists each builder's submissions by week.

Week 1 opens Monday, December 14 at 9:00 AM PT. Sign-in has to be live on `buildbreak.sh` before the first builder tries to submit. Target: production sign-in verified by Sunday, December 13.

The setup has three owners. Wayne does anything that needs his login or reveals a secret. A computer use agent (Claude or Codex) clicks through the GitHub and Google consoles. A coding agent writes the code and runs the Convex CLI. Every task below names its owner.

## What a builder sees

1. A visitor lands on `buildbreak.sh`. The top right of the page shows **Log in** and **Sign up**.
2. Either button opens the same small chooser: **Continue with GitHub** and **Continue with Google**. Sign up and Log in are the same OAuth flow. The heading copy is the only difference.
3. The builder approves on GitHub or Google and lands back on the homepage, signed in.
4. The Log in and Sign up buttons swap for the builder's avatar and name, plus **Submit**, **Profile** and **Sign out**.
5. **Submit** opens the gallery form for the current week. One submission per builder per week, editable until that week closes.
6. **Profile** (`/profile`) shows the builder's name, avatar and linked provider, then five week rows. Each row shows that week's submission or "No submission yet".
7. `/gallery` is public. Anyone can browse submissions by week. Signed-in builders also see **Submit**.

The existing email signup form on the homepage stays as it is. It collects launch alerts and doesn't need an account.

## Decisions

These are the defaults this PRD builds on. Change any of them before the coding agent starts.

| Decision | Default | Why |
|---|---|---|
| Auth library | Convex Auth, current component version (`setupConvexAuth`) | The docs at docs.convex.dev/auth/convex-auth mark it the stable release. It runs inside the Convex deployment, so there's no third-party auth bill or dashboard. |
| Providers | GitHub and Google only | What Wayne asked for. Builders already have one of the two. |
| Dev and prod | Separate OAuth apps per environment for both providers | Each Convex deployment has its own callback host. A GitHub OAuth app takes one callback URL, so dev and prod can't share one. Separate Google clients keep dev test users out of prod. |
| Who holds secrets | Wayne copies each client secret straight into the Convex dashboard | Computer use works by screenshots. A secret on screen ends up in the agent's context and transcript. Wayne's hands are the only path that never puts it there. |
| Submissions per week | One per builder per week, editable until the week closes | Matches "ship one app per week". Keeps the gallery readable. |
| Week close time | Sunday 11:59 PM PT for weeks 1 to 4, Friday January 15 11:59 PM PT for week 5 | Matches the schedule in `src/data/site-content.json`. Needs Wayne's confirmation. |
| Profile visibility | `/profile` is private to the signed-in builder | Public builder pages can come later. The gallery already shows names on each card. |
| Account linking | GitHub and Google sign-ins with the same email stay separate accounts | Linking needs the docs to confirm how Convex Auth handles it. Not worth the risk before launch. |

## Environments

Both deployments live in the Convex project `waynesutton:buildbreak-701e4`.

| | Dev | Prod |
|---|---|---|
| Deployment | `giant-penguin-862` | `incredible-lyrebird-592` |
| Cloud URL | https://giant-penguin-862.convex.cloud | https://incredible-lyrebird-592.convex.cloud |
| HTTP Actions URL | https://giant-penguin-862.convex.site | https://incredible-lyrebird-592.convex.site |
| Site the builder uses | http://localhost:5173 | https://buildbreak.sh |
| `SITE_URL` env var | `http://localhost:5173` | `https://buildbreak.sh` |
| GitHub OAuth app | Build Break (dev) | Build Break |
| GitHub callback URL | https://giant-penguin-862.convex.site/oauth/github/callback | `<prod CONVEX_SITE_URL>/oauth/github/callback` |
| Google OAuth client | Build Break web (dev) | Build Break web |
| Google redirect URI | https://giant-penguin-862.convex.site/oauth/google/callback | `<prod CONVEX_SITE_URL>/oauth/google/callback` |
| Google JavaScript origin | http://localhost:5173 | https://buildbreak.sh |
| Env vars to set | `AUTH_GITHUB_CLIENT_ID`, `AUTH_GITHUB_CLIENT_SECRET`, `AUTH_GOOGLE_CLIENT_ID`, `AUTH_GOOGLE_CLIENT_SECRET`, `SITE_URL` | Same five names, prod values |

### The prod callback host

The callback host is whatever the deployment's `CONVEX_SITE_URL` resolves to. Convex's custom domains page says overriding `CONVEX_SITE_URL` changes the redirect URLs and the token issuer for Convex Auth.

`buildbreak.sh` already points at prod static hosting. Task 2 checks whether it is also set as the prod `CONVEX_SITE_URL` override:

- If it is, the prod callbacks are `https://buildbreak.sh/oauth/github/callback` and `https://buildbreak.sh/oauth/google/callback`. This is the better result: Google's consent screen shows `buildbreak.sh` instead of a `.convex.site` host.
- If it isn't, the prod callbacks use `https://incredible-lyrebird-592.convex.site`.

Register Google's prod client with both hosts, since Google accepts several redirect URIs. GitHub takes one, so register whichever host task 2 finds.

## How it fits this codebase

### Routing with static hosting

`convex/convex.config.ts` runs `@convex-dev/static-hosting` in component-owned root mode. The static site owns `/`, and every route in `convex/http.ts` moves under `/api` (that's why the geo endpoint is `/api/geo`).

Convex Auth's OAuth methods don't go through `convex/http.ts`. Each provider is its own component, mounted with its own `httpPrefix` (`/oauth/github`, `/oauth/google`). Convex registers component mounts separately from the app router, so the `/api` prefix shouldn't apply to them. The callback path stays `/oauth/github/callback`.

That still needs proof on a live deployment. The static site is mounted at `/` and could catch `/oauth/...` first. Task 9 curls the callback path on dev and checks it returns the auth component's response, not the Build Break `index.html`. If it returns HTML, fall back to app-owned root routing as the static hosting README describes ("Keep existing HTTP routes at the root"), and keep `/api/geo` working by registering it at that exact path.

### Files the coding agent writes

Read `convex/_generated/ai/guidelines.md` first, as `CLAUDE.md` says. Then follow https://docs.convex.dev/auth/convex-auth/methods/oauth.md and the GitHub and Google server API pages under https://docs.convex.dev/convex-auth-api/methods/. The snippets below summarize those pages. Copy exact imports and names from the docs, not from here.

Don't write code from the older Convex Auth API: no `convexAuth({ providers })`, no `auth.addHttpRoutes`, no `authTables`, no `JWT_PRIVATE_KEY` or `JWKS`, no `npx @convex-dev/auth` wizard.

**`package.json`**: add `@convex-dev/auth`. Wayne approves the install (task 7).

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
  repoUrl: v.optional(v.string()),
  screenshotId: v.optional(v.id("_storage")),
  teammates: v.optional(v.array(v.string())), // X handles, up to 3
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_userId_and_weekId", ["userId", "weekId"])
  .index("by_weekId", ["weekId"]),
```

The `users` table doesn't store email. Convex Auth already holds the verified email inside its own components. Keeping it out of app tables means no public query can leak it by mistake.

**`convex/submissions.ts`**:

- `generateUploadUrl` mutation. Signed-in builders only.
- `upsertMySubmission` mutation. Reads the caller from `getAuthUserId(ctx)`, never from args. Checks the week is open server-side using week windows that live in Convex code, not the browser clock. Validates lengths and that URLs are `https://`. Checks the screenshot is an image under 5 MB.
- `listByWeek` public query. Returns cards with title, summary, URLs, screenshot URL, builder name, avatar and GitHub login. Uses `.take()` with a limit, never an unbounded `.collect()`.
- `mySubmissions` query. The signed-in builder's own submissions, keyed by week, for `/profile`.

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
| App description (GitHub) | "Sign in to submit your Build Break project to the gallery." | |

## Security rules

Every agent and every task follows these. They're also the checklist for task 16.

1. **No secret ever lands in the repo, chat, a print, a screenshot description or a shell command.** Client secrets go from the provider page to the Convex dashboard, pasted by Wayne. No `.env` file holds them. `npx convex env set` is never run with a secret value in the command, since that lands in shell history and agent transcripts.
2. **Client IDs aren't secret, but they stay out of the public repo anyway.** They live only in Convex env vars.
3. **No `VITE_` variable holds anything sensitive.** Vite inlines every `VITE_` variable into the public bundle.
4. **This repo is public** (github.com/waynesutton/buildbreak). The computer use runbook names Wayne's accounts, so it lives at `prds/private/auth-computer-use-runbook.md`, which is gitignored. Before any commit, run `git status` and confirm nothing under `prds/private/` is staged.
5. **Computer use stops before any secret appears on screen.** When it reaches "Generate a new client secret" on GitHub or the client-created dialog on Google, it stops and hands off to Wayne. It doesn't screenshot, read aloud, copy or type a secret.
6. **Narrow scopes.** GitHub: the component's defaults only, no repo access. Google: `openid`, `email` and `profile` only. Those are non-sensitive scopes, so Google doesn't require app verification for them.
7. **Exact redirect allowlists.** `allowedRedirectOrigins` is `[SITE_URL]`, nothing wider. No wildcard or `localhost` entry on prod.
8. **Identity comes from the session, never from args.** Every submission mutation calls `getAuthUserId(ctx)` and refuses when it's `null`. No mutation takes a `userId` argument.
9. **Public queries return public fields only.** `listByWeek` never returns email, provider IDs or storage IDs.
10. **Uploads are gated.** `generateUploadUrl` requires sign-in. The save mutation checks content type and size, and drops the file if the check fails.
11. **Prod gets fresh credentials.** The prod OAuth apps are separate from dev. If any secret shows up anywhere it shouldn't, Wayne regenerates it at the provider and resets the Convex env var the same day.
12. **Run the security checks before prod.** The coding agent runs the `builder-sec-check` and `convex-authz` skills against the branch before task 20.

## Task list

Chronological. Owners: **Wayne** (needs his login, a secret, an approval or a decision), **Computer use** (Claude or Codex driving the browser), **Coding agent** (writes code, runs the Convex CLI).

### Done

- [x] Convex dev deployment `giant-penguin-862` and prod deployment `incredible-lyrebird-592` in project `buildbreak-701e4`. (Coding agent, 2026-12-06)
- [x] Prod static hosting live at `buildbreak.sh`, with `www` redirecting to the apex. (Coding agent and Wayne, 2026-12-06)
- [x] Favicons, `icon-512.png` and the 1200x630 Open Graph card ship in `public/`. (Coding agent, 2026-12-06)
- [x] `/login` and `/gallery` routes exist as loading placeholders, with their nav links commented out. (Coding agent, 2026-12-07)
- [x] This PRD and the private computer use runbook. (Coding agent, 2026-12-08)

### To do

| # | Task | Owner | Status |
|---|---|---|---|
| 1 | Confirm the defaults in "Decisions", especially week close times and one submission per week. | Wayne | To do |
| 2 | Run `npx convex env get CONVEX_SITE_URL --prod` (read only) and record the prod callback host in the Environments table. | Coding agent | To do |
| 3 | Create GitHub OAuth app **Build Break (dev)** under `waynesutton`, with the dev homepage and callback URL. Upload `icon-512.png`. Stop at the client secret. | Computer use | To do |
| 4 | Generate the dev GitHub client secret. Paste the client ID and secret into Convex dashboard > `giant-penguin-862` > Settings > Environment Variables as `AUTH_GITHUB_CLIENT_ID` and `AUTH_GITHUB_CLIENT_SECRET`. Set `SITE_URL` to `http://localhost:5173`. | Wayne | To do |
| 5 | In Google Cloud, create or pick the project `buildbreak`, set up the Google Auth Platform consent screen (External, app name Build Break, scopes `openid` `email` `profile`, no logo yet), then create web client **Build Break web (dev)** with the dev origin and redirect URI. Stop when the client-created dialog appears. | Computer use | To do |
| 6 | Copy the dev Google client ID and secret from that dialog into the dev deployment as `AUTH_GOOGLE_CLIENT_ID` and `AUTH_GOOGLE_CLIENT_SECRET`. Google may only show the secret once. | Wayne | To do |
| 7 | Approve installing `@convex-dev/auth`. | Wayne | To do |
| 8 | Build the backend: config, `auth.config.ts`, `auth.ts`, `users.ts`, schema, `submissions.ts`. Push to dev with `npx convex dev --once`. | Coding agent | To do |
| 9 | Curl `https://giant-penguin-862.convex.site/oauth/github/callback` and confirm it isn't the static `index.html`. If it is, switch to app-owned root routing and keep `/api/geo`. | Coding agent | To do |
| 10 | Build the frontend: `ConvexAuthProvider`, `AuthBar` on the homepage, `/gallery`, `/profile`, `/login` redirect, sitemap and robots updates. Run typecheck and build. | Coding agent | To do |
| 11 | Sign in on localhost with GitHub, then Google. Reload and stay signed in. Submit for the current week, edit it, check `/profile`, sign out. | Wayne | To do |
| 12 | Create GitHub OAuth app **Build Break** with homepage `https://buildbreak.sh` and the prod callback from task 2. Upload `icon-512.png`. Stop at the client secret. | Computer use | To do |
| 13 | Generate the prod GitHub secret. Paste the ID and secret into Convex dashboard > `incredible-lyrebird-592` > Environment Variables. Set `SITE_URL` to `https://buildbreak.sh`. | Wayne | To do |
| 14 | Create Google web client **Build Break web** with origin `https://buildbreak.sh` and both prod redirect URIs. Add `buildbreak.sh` as an authorized domain. Stop at the client-created dialog. | Computer use | To do |
| 15 | Copy the prod Google ID and secret into the prod deployment. | Wayne | To do |
| 16 | Run the security checklist above, plus `builder-sec-check` and `convex-authz`. Fix anything they find. | Coding agent | To do |
| 17 | Fill the privacy page that Google's consent screen links to (`/terms` or a new `/privacy`), so the app can move from Testing to In production. | Coding agent drafts, Wayne approves | To do |
| 18 | Move the Google consent screen from Testing to In production. Leave it in Testing and the 100 test-user cap blocks everyone else. | Computer use, Wayne confirms | To do |
| 19 | Approve the production deploy. | Wayne | To do |
| 20 | Run `npm run deploy` (Convex deploy plus static upload). The deploy guard skill announces the target first. | Coding agent | To do |
| 21 | Sign in on `buildbreak.sh` with both providers. Submit a test entry to week 1, check `/profile`, delete the test entry. | Wayne | To do |
| 22 | Update `task.md`, `changelog.md` and `files.md`. Draft the commit. Commit and push only when Wayne says so. | Coding agent | To do |

## Verification

The feature ships when all of these pass on prod:

- GitHub and Google sign-in both return to `https://buildbreak.sh` signed in, and a reload keeps the session.
- Canceling on the provider page shows one plain error line, not a blank page.
- A signed-out request to `upsertMySubmission` fails.
- A submission saved after its week closes fails on the server, even if the browser clock is wrong.
- `listByWeek` responses contain no email addresses.
- `/api/geo`, `/stats`, `/llms.txt` and the homepage signup form still work.
- `git ls-files prds/private` prints nothing.
- No secret appears in the repo, the built `dist/` bundle or the thread.

## Open questions

- Week close times, and whether builders can submit late for a past week. Default: no.
- Teams: does each teammate get their own submission, or does one builder submit with teammates listed? Default: one submitter, up to three teammate X handles.
- Should the gallery show anything before the first submission lands, or keep the loading line until then?
- Does the Google Cloud project go under the `convex.dev` organization or a personal project? Creating it under the org may need an admin to approve.

## Out of scope

- Voting, judging and winners.
- Public builder pages (`/u/<login>`).
- Linking the new accounts to the existing email signup rows.
- Email sign-in, passkeys or other providers.
