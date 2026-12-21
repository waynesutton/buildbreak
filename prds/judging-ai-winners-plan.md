# Build Break: Judging, AI scanner, and winner handoff plan

Status: Plan only (no app code built yet).
Updated to align with commit `df00b0e` (live eligibility scanner in `convex/scan.ts`, live Resend email + perks + `winnerSubmissionIds` in `convex/email.ts` and `AdminEmail.tsx`, and `superAdmin` roles), commit `9ad58cc` (`skills/buildbreak/SKILL.md`, `references/log-format.md`, `references/partners.md`, `src/data/partner-signals.json`), and proven AI Gateway patterns from `waynesutton/vibeapps`.

## Goal

Make weekly judging and winner selection fast for judges, automate repo and `hackathon.md` verification at each week's deadline using Convex AI Gateway, reuse the exact partner signals from `src/data/partner-signals.json` as a single source of truth, give judges and partners one Winner Handoff view with full contact details, show published winners in `/gallery` by week, and leave clean hooks for the upcoming Resend email system.

---

## 1. What Build Break already has vs. what we add

Already shipped in `buildbreak`:
- `submissions` table with `status` (`pending` | `approved` | `rejected`), `weeklyWinner`, `grandWinner`, `stack`, `demoUrl`, `repoUrl`, and builder + teammate contact fields (`userContacts` for email, `xHandle`, `linkedinUrl`, `teammateEmail`, `teammateName`, `teammate`, `teammateLinkedinUrl`).
- `convex/admin.ts` with `requireAdmin`, `listSubmissions`, `setSubmissionStatus`, and `setWinner` (enforces 1 weekly winner per week and 1 grand prize winner overall).
- `src/components/AdminPage.tsx` with Week 1-5 tabs, status filters with counts, and private rejection reasons.
- `skills/buildbreak/SKILL.md`, `skills/buildbreak/references/log-format.md`, `skills/buildbreak/references/partners.md`, and `src/data/partner-signals.json` covering all 17 confirmed partners, their Docs and Agent docs links, detection signals (`packages`, `env`, `files`, `hosts`), and the December 14, 2026 new-app check.

What we add:
1. AI submission scanner powered by Convex AI Gateway + `@convex-dev/workpool`, importing `src/data/partner-signals.json` directly.
2. Lightweight judge voting and private notes inside `/admin`.
3. Admin **Winners** handoff tab with full contact details, partner handoff copy/CSV export, prize fulfillment checklist, and per-week `Publish to /gallery` toggle.
4. Public `/gallery` winner spotlight per week plus a combined **Winners** tab (only showing published winners).
5. Deadline auto-scan cron (runs once after each week closes) plus manual scan/rescan controls.
6. Resend-ready email hooks (copyable drafts + `mailto:` until `@convex-dev/resend` is wired).

---

## 2. AI submission scanner (aligned with the updated Build Break skill)

### Packages and environment variables
- Install `@convex-dev/ai-sdk-provider`, `ai`, and `@convex-dev/workpool` (same stack as `vibeapps`).
- Register `workpool` in `convex/convex.config.ts` (`maxParallelism: 4` to stay inside GitHub API rate limits).
- Add optional env vars in `convex/convex.config.ts`:
  - `GITHUB_TOKEN`: read-only public-repo GitHub token so scanning 50-300 repos does not hit GitHub's 60 req/hr unauthenticated limit.
  - `AI_JUDGE_MODEL`: optional gateway model override (defaults to a Convex AI Gateway model id such as `anthropic/claude-sonnet-4-5`). Convex AI Gateway authenticates with the deployment's own service token, so no LLM API key is stored in the repo.

### Single source of truth for partner verification
Import `src/data/partner-signals.json` directly in Convex (the same way `convex/partnerStack.ts` imports `src/data/site-content.json`). Whenever a partner or signal is added to `partner-signals.json`, both the builder skill (`references/partners.md`) and the AI scanner stay in sync with zero duplicated lists.

### Deterministic checks (mirroring `SKILL.md` before calling the LLM)
Run these exact checks in code first so facts are never guessed by the model:

1. **Repo fetch (bounded GitHub API reads)**
   - Fetch the repo tree, `hackathon.md` (if present), `package.json` (root + workspaces), `convex/schema.ts`, `convex/convex.config.ts`, checked-in tool configs (`.mcp.json`, `verify.config.ts`, `.revyl/`, `.entire/settings.json`), and up to 20 `convex/` source files.
   - Ignore agent tooling noise (`convex/_generated/`, `.agents/`, `.claude/`, `.cursor/`, `.opencode/`, `skills-lock.json`) when measuring product code, matching `SKILL.md`.
   - Redact any secret-shaped strings (API keys, tokens, JWTs, email-shaped strings) before storing or prompting, matching `vibeapps/convex/hackathonLog.ts` and `SKILL.md`'s public data rules.
2. **Exact 4-point eligibility check from `SKILL.md` (`Check a submission`)**
   - **Public GitHub repo**: verify the repo is reachable; record `not_found_or_private` if 404/403.
   - **Live app URL**: HTTP check on `demoUrl` (status code, reachable vs. 404/timeout).
   - **Convex + partner stack verification**:
     - Verify `convex` from `convex/` schema/functions.
     - Match all 17 partners using the 4 signal types in `src/data/partner-signals.json`:
       - `packages`: manifest dependency plus an actual import, SDK call, or registered component in `convex/convex.config.ts` (a manifest dependency alone is flagged as weak/unused, matching `SKILL.md`).
       - `env`: code or config reading the env var name (never `.env` files).
       - `files`: checked-in paths (`convex/`, `verify.config.ts`, `.revyl/`, `.entire/settings.json`, `.entire/`).
       - `hosts`: API or MCP hosts in source or checked-in config (`treg.to/mcp`, `api.instabox.sh`, `api.hedra.com`, `api.anchorbrowser.io`, `git.cafe/mcp`, `git.cafe`).
     - Tag each verified partner as `app_code` or `build_tooling` (for MCP/CI/config-only partners like Treg, Entire, or Revyl), and ignore mentions in `README.md` or docs.
     - Output three lists: `verifiedPartners`, `claimedButUnverified`, and `detectedButUnclaimed`.
   - **December 14, 2026 new-app check**:
     - Check earliest Git commit date on GitHub.
     - If commits predate `2026-12-14`, record `preEventWarning: true` with the earliest commit date (and note whether `hackathon.md` has a `### before Build Break` entry). Never auto-reject; surface the warning to judges.
3. **`hackathon.md` parser (matching `references/log-format.md`)**
   - Note that `hackathon.md` is recommended, not required. Missing `hackathon.md` is shown as an info badge and factored into the Submission score, never a hard block.
   - When present, parse all 14 header fields (`Project`, `Event`, `What it does`, `Live app`, `Repo`, `Frontend`, `Convex deployment`, `Components`, `Partner stack`, `Convex features`, `Auth`, `AI models`, `Started`, `Last updated`), the `## Partner evidence` lines (with file paths), and the `## Log` entries (`### before Build Break` and dated `### YYYY-MM-DD - <sha>` entries).
   - Cross-check `Partner stack` in `hackathon.md` against both the builder's submitted `stack` checkboxes and the scanner's `verifiedPartners`.

### LLM rubric evaluation (via `convexGateway`)
Wrap all fetched repo text and `hackathon.md` inside untrusted-data delimiters to prevent prompt injection. Score 1 to 10 on four criteria:
1. **Stack and Convex depth** (real Convex schema/indexes/functions/components + genuine partner stack usage, not a thin wrapper).
2. **Idea and originality** (useful, clear problem, creative execution).
3. **Submission and build log** (working live URL, clean public repo, accurate `hackathon.md` build log).
4. **Quality and polish** (completeness, UX, engineering craft).

Return structured JSON: per-criterion scores and 1-line reasons, weighted overall score, 2-sentence summary, top strengths, red flags, and a short partner-evidence note.

### Week-level AI Winner Pick (synthesis step)
After all submissions for a week finish scanning, run one synthesis action over the top 10 ranked entries to write a `weekAiSummaries` record:
- `recommendedSubmissionId` (AI #1 pick)
- `runnerUpIds` (next 2 to 4 finalists)
- Plain-English rationale comparing why #1 beats the runners-up across stack, idea, submission, and quality.
- Never auto-sets `weeklyWinner`; a human admin always clicks the final pick.

### Schema additions
- `aiReviews` (indexed `by_submissionId`, `by_weekId`):
  - `submissionId`, `weekId`, `scannedSubmissionUpdatedAt`, `status` (`queued` | `running` | `completed` | `failed`), `model`, `scannedAt`, `error`
  - `repoStatus` (`ok` | `not_found_or_private` | `error`), `liveUrlStatus` (`ok` | `error` | `unknown`), `liveUrlCode`
  - `hasHackathonMd`, `hackathonHeader`, `hasBeforeBuildBreakEntry`, `earliestCommitAt`, `preEventWarning`
  - `verifiedPartners` (array of `{ id, kind: "app_code" | "build_tooling", files: string[] }`), `claimedButUnverified`, `detectedButUnclaimed`
  - `criteriaScores` (`stack`, `idea`, `submission`, `quality`), `overallScore`, `summary`, `strengths`, `redFlags`
- `weekAiSummaries` (indexed `by_weekId`):
  - `weekId`, `recommendedSubmissionId`, `runnerUpIds`, `rationale`, `generatedAt`, `submissionCount`, `autoScanTriggeredAt`
- `judgeVotes` (indexed `by_submissionId`, `by_weekId`, `by_judge_and_submission`):
  - `submissionId`, `weekId`, `judgeUserId`, `vote` (`1` or `1-5`), `note` (optional private judge note), `updatedAt`
- `weekSettings` (indexed `by_weekId`):
  - `weekId` (`week-1`..`week-5` | `grand`), `winnerPublished` (boolean, default `false`), `publishedAt`
- Winner fulfillment fields (on `submissions` or a `winnerFulfillment` table indexed `by_submissionId`):
  - `notifiedAt`, `convexPrizeSentAt`, `partnerCreditsSentAt`, `opsNotes`

---

## 3. Streamlined human judging workflow

Keep it lighter than `vibeapps` because Build Break already uses `users.isAdmin` with GitHub and Google sign-in (no separate judge passwords or judging groups).

1. **AI pre-triage on all non-rejected entries**: scanning both `pending` and `approved` entries lets judges spot dead URLs, missing Convex, unverified partner claims, or pre-Dec 14 repos before clicking Approve.
2. **Async judge voting**: any admin judge can click `+1` (or 1-5) and leave a short private note. Sort the list by `AI Rank`, `Judge Votes`, `Flagged`, or `Newest`.
3. **Final pick with double-win guard**: Wayne (or lead admin) clicks `Pick as weekly winner` or `Pick for grand prize`. `admin:setWinner` checks normalized `repoUrl` across prior weekly winners so the same app cannot win two weekly prizes while remaining eligible for the Grand Prize.

---

## 4. Admin Winners & Partner Handoff tab

Add a **Winners** tab to `/admin` alongside `Submissions` and `Users`:
- Shows all 6 slots in one view: **Week 1, Week 2, Week 3, Week 4, Week 5, and Grand Prize**.
- Each winner card shows:
  - App title, screenshot, summary, live URL, GitHub repo, `hackathon.md` link, AI summary, and verified partner stack badges.
  - **Full contact block** (builder + teammate): name, verified email (click to copy + `mailto:`), GitHub username, X handle, LinkedIn URL.
  - **Partner handoff actions**:
    - `Copy partner handoff`: formatted summary with app links, verified partner usage, and full contact details ready to paste into partner Slack or email.
    - `Export winners CSV`: spreadsheet export for prize ops and accounting.
  - **Fulfillment checklist**: `Winner notified`, `Convex prize sent`, `Partner credits sent`, plus an internal ops note.
  - **Public visibility toggle**: `Publish to /gallery` switch per week (and Grand Prize), **off by default** so picks stay private until Wayne announces them.
- **Partner privacy**: do not make partner contacts full `isAdmin` users (admins can reject entries and view all users' private emails). Start with `Copy partner handoff` and `Export winners CSV`; add a scoped read-only partner handoff link only if needed later.

---

## 5. Public `/gallery` winner display

- Update `submissions:listByWeek` to return `isWeeklyWinner` and `isGrandWinner` **only** when that week's `weekSettings.winnerPublished === true`. Unpublished picks never leave admin-only queries.
- Add a **Winners** tab beside `Week 1`..`Week 5` in `GalleryPages.tsx` showing all published weekly winners plus the Grand Prize.
- Inside each week tab (`Week 1`, `Week 2`, etc.), pin the published winner at the top with a flat `#f9f964` star-gold border and `WEEK N WINNER` badge (matching `DESIGN.md`: flat palette, no gradients, no emojis).

---

## 6. Deadline automation and manual controls

- **Automated**: a Convex cron runs every 15 minutes and checks whether any week's `closesAt` has passed with `autoScanTriggeredAt` unset. When it fires, it records `autoScanTriggeredAt`, enqueues all `pending` and `approved` submissions for that week in Workpool (`maxParallelism: 4`), and runs `generateWeekAiSummary` once the batch completes.
- **Manual**:
  - `Run AI Scan (Week N)` button in Admin to scan unscanned or stale entries anytime.
  - `Rescan` button on any individual submission (with a `Stale` badge if `submission.updatedAt > aiReview.scannedSubmissionUpdatedAt`).
  - `Re-run AI Winner Pick` button after manual approvals or rejections.
- **Never automated**: rejecting submissions, setting `weeklyWinner`/`grandWinner`, toggling `Publish to /gallery`, and sending emails.

---

## 7. Email system readiness (for upcoming Resend integration)

- Source recipient addresses from `userContacts` (builder) and `submissions.teammateEmail` (teammate).
- Until `@convex-dev/resend` is added, clicking `Email winner` in the Winners tab opens a pre-filled subject and body draft with a one-click Copy button and `mailto:` fallback, and lets Wayne mark `Winner notified`.
- When Wayne adds `@convex-dev/resend`, plug it into `convex/emails/` using the `vibeapps` pattern: global `emailsEnabled` kill switch, per-type toggles (`winner_announcement`, `submission_approved`, `submission_rejected`, `weekly_recap`), preview before send, and an `emailLogs` table to prevent duplicate sends.

---

## 8. Ordered implementation steps

1. **Wayne:** Pick the admin layout (Cards + Winners tab vs. Split judge queue) and confirm any changes to the 4 rubric weights or partner-handoff fields.
2. **Wayne:** Create a read-only public-repo GitHub personal access token and set `GITHUB_TOKEN` in Convex dev and prod environment variables (or approve running the first scan later once set).
3. **Wayne:** Approve installing `@convex-dev/ai-sdk-provider`, `ai`, and `@convex-dev/workpool` and starting Phase 1 implementation.
4. **Agent:** Install the three packages, register `workpool` in `convex/convex.config.ts`, and add `aiReviews`, `weekAiSummaries`, `judgeVotes`, `weekSettings`, and fulfillment fields to `convex/schema.ts`.
5. **Agent:** Build the GitHub repo fetcher, `hackathon.md` parser (`references/log-format.md` format), deterministic partner verifier importing `src/data/partner-signals.json`, Dec 14 commit check, secret redactor, Convex AI Gateway rubric scorer, week-level AI Winner synthesis, and deadline auto-scan cron.
6. **Agent:** Build the Admin Judging UI (AI banner, scores, rubric drawer, judge votes, scan/rescan controls), the Admin Winners Handoff tab (contact cards, Copy Partner Handoff, CSV export, fulfillment checklist, email draft modal, Publish toggle), and the double-win guard in `admin:setWinner`.
7. **Agent:** Update `submissions:listByWeek` and `src/components/GalleryPages.tsx` to display published weekly winners pinned per week and in a combined Winners tab.
8. **Agent:** Run `npm run typecheck`, test the scanner against real public repos on dev, and show a live walkthrough of Admin Review, Winners Handoff, and `/gallery`.
9. **Wayne:** Review the local test results and approve committing, pushing to GitHub `main`, and deploying to `buildbreak.sh`.
10. **Agent:** Commit, push, and deploy from a clean `origin/main` worktree, then verify the live site.
11. **Wayne:** Later, when ready for automated emails, provide `RESEND_API_KEY` in Convex env vars and approve wiring `@convex-dev/resend` to the existing email hooks.
