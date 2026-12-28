# Submission eligibility checks

2026-12-20 21:53 UTC

Check new and edited entries in the background. Let admins check older entries by week and retry individual checks. Keep results private and separate from moderation, with no automatic approval, rejection or winner changes.

Look for a reachable HTTPS demo, a public GitHub repository, early project history, duplicate links within the week and evidence of the declared stack. Treat missing evidence as a lead for judges. Report unavailable checks separately. Never execute submitted code or retain its contents.

Verify network boundaries, stack signals, stale jobs, admin access, filters and public response fields. Run frontend and Convex type checks and a Vite build.

## Review workflow

1. A save queues a check. Edits invalidate older results. For older pending submissions, use the weekly batch button under Admin → Submissions.
2. Review the list of checks. Flagged and Incomplete both show pending entries and can overlap. Duplicate checks and batch selection cover the newest 300 submissions in the selected week.
3. Retry an incomplete check with Recheck. The button becomes available after ten minutes if a job stalls. Approval and rejection stay manual.

The scanner follows up to four redirects on public IPv4 HTTPS destinations using the default port. A successful HTTP response does not prove the app works. GitHub checks use public repository metadata, history before Dec 14 Pacific time, the file tree and up to 12 small source files or manifests. A template can explain early history. Package, file, host and environment name matches are evidence only.

## What flags an entry (updated 2026-12-22)

| Check | Flag | Can't finish |
|---|---|---|
| Live app | Any HTTP error except the ones on the right, such as 404 | 401, 403, 429, 503 or no answer |
| Repository | Missing or not public | GitHub didn't answer |
| Started | Repository or commits from before Dec 14 Pacific time | GitHub didn't answer |
| Build log | No `hackathon.md` anywhere in the repo | Partial file list |
| Duplicates | Another entry that week uses the same link | |
| Convex | Not found in the files read | Partial file list or unreadable files |
| Earlier weeks | Never. Repeats are allowed, so a match is a gray note | |
| Partners | None picked on the form | |

A picked partner that isn't found in the code is a gray note. It never flags an entry or blocks auto-approval, because the scan reads 12 files at most.

Admin lists every check in this order on every entry. Results saved before this change have no `checks` list. The weekly batch button rechecks the pending ones, and a recheck never auto-approves.

For larger batches, configure the optional GITHUB_TOKEN in Convex with read-only access to public repos. Unauthenticated checks can hit GitHub rate limits. The scanner stores findings and timestamps only. It never sends the token to demo sites or raw file hosts.
