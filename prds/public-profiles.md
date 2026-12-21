# Public builder profiles

## Problem

Builders have a private `/profile` page for their own submissions, but nobody else can see a builder's work in one place, and there's nowhere to list their X and LinkedIn.

## Plan

- Public URL: `https://buildbreak.sh/profile/<username>`. The bare `/profile` stays the signed-in builder's private page.
- `users` gains `username` (lowercase, 2 to 39 characters, letters, numbers and single hyphens), `profileXHandle` and `profileLinkedinUrl`, plus a `by_username` index.
- Usernames default to the GitHub login. Google accounts get a slug from their name (`jane-doe`, then `jane-doe-2`). New accounts get one on sign-up. Existing accounts get one from `users:backfillUsernames`, which runs once after deploy and pages through the table. Builders can change theirs on `/profile`.
- The public page shows avatar, name, GitHub (for GitHub accounts), X and LinkedIn, then **approved** projects only. Pending and rejected entries never leave the server.
- Profile LinkedIn is public because the builder adds it to their profile on purpose. Submission LinkedIn stays admin-only and is only offered as a prefill on the builder's own form.
- Gallery cards link the builder's name to their profile.

## Files

- `convex/schema.ts`, `convex/users.ts`, `convex/profiles.ts` (new), `convex/submissions.ts` (export link cleaners, add `builderUsername`)
- `src/App.tsx`, `src/components/GalleryPages.tsx`, `src/components/ProfilePages.tsx` (new), `src/lib/convexApi.ts`, `src/styles/tokens.css`

## Verification

- `npm run typecheck`, `npm run build`
- Run the backfill on dev, open a public profile, confirm only approved entries show, edit username, X and LinkedIn, and check the validation errors.
