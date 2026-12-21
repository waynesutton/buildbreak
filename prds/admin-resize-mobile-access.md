# Admin: resizable panes, phone fixes, accessibility and whole AI text

## Problem

- AI review text was cut at a fixed length when it was saved, often inside a word.
- Pane widths were fixed.
- On phones, some actions sat off the right edge, and Back jumped to the top of the list.
- An axe scan found few problems, but keyboard focus was lost after most saves.

## Decisions

- New scans ask for shorter text and keep up to 600 characters per reason and 1,200 per summary, ending on a sentence or word. Old reviews can't be restored without a rescan, so the admin ends them on a whole word and says so.
- One `Resizer` for every pane. Widths are saved per browser.
- A click on a handle steps through set widths, because WCAG 2.2 asks for a way to do it without dragging.
- One hook returns lost focus instead of a fix in each screen.

## Not included

- Rescanning old reviews. It costs AI credits and can change scores.

## Verification

- `scripts/test-ai-text.ts`, both type checks and the Vite build.
- Resize, focus, ranking and existing interaction checks on sample data.
- axe-core on every section and the main open states, at 1440 and 390px, light and dark.
- 320 to 1920px in light and dark with no sideways overflow or script errors.
