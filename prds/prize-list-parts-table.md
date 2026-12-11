# Prize list: parts list table

Status: chosen Dec 11, 2026. Not built yet. Wait for Wayne's go before building.

## Decision

When a week unlocks, the blueprint prize panel (the inline section that opens between the week cards and Partners, `src/components/PrizePanel.tsx`) lists that week's prizes as a parts list table, option A of three. The table goes where "Prizes coming soon" sits today. The other two options were prize tiles and list-and-detail.

Mockup: `prds/mockups/prize-list-parts-table.html` (open it in a browser) and `prds/mockups/prize-list-parts-table.png`. Partner names, logos and prize types in the mockup are placeholders.

## What it shows

- Header: week label, state word (locked, running, done), dates, prize count.
- The opened box drawing with a one-line summary: how many prizes, and what qualifies.
- Filter chips over the table: All, plus one chip per prize type in that week's data.
- One row per prize: number balloon, prize name, one line on what the winner gets, partner logo, type.
- The weekly winner prize is pinned first and highlighted.
- On phones each row stacks into a short block (number, then prize, logo and type).
- Sized for 13 to 16 prizes a week.

## Build notes for later

- Store prizes in Convex, one row per prize with its week. A public query returns a week's prizes only once that week's unlock time has passed (Mondays 9:00 AM PT), so a locked week can never leak a prize name.
- Until a week has prizes, the panel keeps today's "Prizes coming soon" state.
- Today only Week 1 opens (`OPENABLE_WEEK_IDS` in `src/components/WeekSchedule.tsx`).
