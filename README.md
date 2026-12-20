# Build Break

Build Break is a five-week virtual build event, open to builders everywhere during Shipmas and into the new year. A new prize unlocks every Monday, with over $20,000 in prizes from Convex and our partners.

It runs December 14, 2026 to January 15, 2027. This repo is the site at [buildbreak.sh](https://buildbreak.sh).

## How the event works

A new prize unlocks every Monday at 9:00 AM PT on buildbreak.sh. There are no prompts. Build anything you like with Convex and the Build Break partner stack, solo or in a team of two.

- Sign in on buildbreak.sh and submit one app per week, with a live URL and a public GitHub repo. You can edit it until that week closes.
- Include a build log in your repo.
- Enter every week, or just the ones that grab you. You can enter the same app again in a later week.
- Judges and agents check each repo to confirm it uses Convex and the partner stack. Submissions stay open while we review.
- Approved projects show up in a public gallery at [buildbreak.sh/gallery](https://buildbreak.sh/gallery).
- Each week has winners, and there's a Grand Prize at the end. A weekly winner can still win it.

| Week | Dates | Closes |
| --- | --- | --- |
| 1 | Mon Dec 14 to Sun Dec 20 | Sunday, 11:59 PM PT |
| 2 | Dec 21 to 27 | Sunday, 11:59 PM PT |
| 3 | Dec 28 to Jan 3 | Sunday, 11:59 PM PT |
| 4 | Jan 4 to 10 | Sunday, 11:59 PM PT |
| 5 | Mon Jan 11 to Fri Jan 15 | Friday, 5:00 PM PT |

Winners are announced Friday, January 22, 2027.

## Partners

Hosted by [Convex](https://www.convex.dev), with:

- [WorkOS](https://workos.com)
- [Firecrawl](https://firecrawl.dev)
- [Daytona](https://daytona.io)
- [Treg](https://treg.to)
- [Photon](https://photon.codes)
- [Composio](https://composio.dev)
- [Mastra](https://mastra.ai)
- [AssemblyAI](https://www.assemblyai.com)
- [Revyl](https://revyl.com)
- [Supermemory](https://supermemory.ai)
- [Entire](https://entire.com)
- [Sentry](https://sentry.io)
- [Instabox](https://instabox.sh)
- [Hedra](https://www.hedra.com)
- [Anchor Browser](https://anchorbrowser.io)
- [Git Cafe](https://git.cafe/)

## Skill

The Build Break agent skill lives at [`skills/buildbreak/SKILL.md`](skills/buildbreak/SKILL.md). Paste this prompt into your coding agent to set up your project:

```text
Set up this project for Build Break (https://buildbreak.sh).

1. Read the Build Break skill at https://github.com/waynesutton/buildbreak/blob/main/skills/buildbreak/SKILL.md and save it with its two reference files into .agents/skills/buildbreak/ (or .claude/skills/buildbreak/ for Claude Code):
   - https://raw.githubusercontent.com/waynesutton/buildbreak/main/skills/buildbreak/SKILL.md
   - https://raw.githubusercontent.com/waynesutton/buildbreak/main/skills/buildbreak/references/log-format.md
   - https://raw.githubusercontent.com/waynesutton/buildbreak/main/skills/buildbreak/references/partners.md
2. Follow SKILL.md. If this folder has no app yet, help me start a Convex app. If it has one, create or update hackathon.md at the project root from the evidence in this repository.
3. Do not commit or push anything. Show me hackathon.md when done.
```

## Stack

- [Convex](https://www.convex.dev) for the database, server functions, and sign-in with Convex Auth
- [@convex-dev/static-hosting](https://www.convex.dev/components/static-hosting) to serve the site from Convex
- React 19, Vite, and TypeScript

## Preview prize cards locally

With a local draft in `src/data/prizes-preview/week-1.tsx`, visit `http://localhost:5173/?preview=prizes` and select **Open the box**. Partner cards wrap into new rows as the list grows. Git ignores the drafts and Vite excludes them from production builds.

## License

[MIT](LICENSE)
