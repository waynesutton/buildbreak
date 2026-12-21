# Separate AI and judge rankings in /admin

## Problem

Submissions sorts by AI score or votes inside status groups, and the sort sits in a small menu. With 60 or more entries, nobody can see who the AI puts first, who the judges put first, or where the two disagree.

## Approach

Submissions gets three tabs under the title:

- **Review queue** is the current screen, unchanged.
- **AI ranking** lists every entry by AI score.
- **Judge ranking** lists every entry by human votes.

A new sidebar section was the other choice. Tabs won because each ranking uses the same week, entry detail and shortcuts, and the phone tab bar is full.

## Rules

- Each ranking uses its own signal only. A judge ranking never uses the AI score to break a tie.
- Entries with the same score or votes share a place and are listed by name.
- Entries with no score or no votes sit in their own group without a place. Rejected entries are never ranked.
- Each row also shows its place in the other ranking.
- Search doesn't change anyone's place. The status filter belongs to the review queue.
- The tab is in the URL as `rank=ai` or `rank=judges`.

No Convex changes in the first release. `judging:getWeekJudgingData` already returned scores and votes.

## Who voted

`judgeVotes` has stored the judge on every vote from the start, but the admin only showed a count. `getWeekJudgingData` now also returns each voter's name, vote time and note, to admins only. A removed vote is deleted, so there is no history of withdrawn votes.

## Files

`src/lib/adminRanking.ts`, `scripts/test-admin-ranking.ts`, `src/components/AdminSubmissions.tsx`, `src/components/AdminPage.tsx`, `src/lib/useAdminLocation.ts`, `src/styles/admin.css`, `DESIGN-ADMIN.md`.

## Verification

- Ranking test: order, ties, missing values.
- Type check and Vite build.
- Both tabs in split and table view, light and dark, 320 to 1920px.
- Voting while on Judge ranking keeps the same entry open.
