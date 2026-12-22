# Build Break admin design guide

Read this before changing anything under `/admin`. The public site keeps `DESIGN.md`.

| Where | What |
|---|---|
| `src/components/AdminUi.tsx` | Shared parts. Use these before writing markup |
| `src/components/AdminShell.tsx` | Sidebar, phone tabs, theme, account menu and `ADMIN_NAV` |
| `src/lib/useAdminLocation.ts` | Section, week and open record in the URL |
| `src/styles/admin.css` | Every admin style, scoped under `.adm` |

## Layout

A sidebar and a split inbox. The list groups records by status on the left. The open record fills the right.

- `PageBar` holds the section's filters and actions. `Split`, `ListGroup` and `ListItem` make the list. `Detail` makes the record.
- List and record scroll separately on desktop.
- Submissions can switch to a full-width table, where the record opens in a `Drawer`. Use a plain table for flat lists such as Users.
- `PageTabs` splits a section into whole views, directly under the title. Use it when the views share the same records. Use `Segmented` for filters inside a view.
- The sidebar starts as an icon rail from 861 to 1100px. Collapsing, expanding or dragging it is remembered.
- At 860px and below, or on a phone held sideways, sections move to tabs at the bottom and the record covers the list.
- The content uses the full window width. Long text stops at about 80 characters.
- The URL keeps the section, week and record, so links and Back work.

## Resizing

Every line between two panes is a `Resizer` (`AdminResizer.tsx`): sidebar, list, record columns, email preview, table drawer and the Site stats side column.

- Add a pane to `PANES` with its narrowest, widest and how much its neighbor keeps. Give the default and the same limits in `admin.css`.
- Use `Columns` for a record with two columns. It brings its own handle.
- Every handle works three ways: drag, arrow keys (Shift for bigger steps, Home and End for the limits), and a click that steps through wider, narrowest and default.
- Widths are saved in this browser. Handles never show on phones.

## Keyboard

In Submissions, J and K move, A approves, R rejects, V votes and `/` searches. They stop while someone types or a confirm box is open, and can be turned off. R always asks for a reason. No shortcut sends email, deletes or publishes.

## Themes

Light is the default. Dark keeps the midnight palette buildbreak.sh uses today. The choice is saved per browser and never changes the public site.

Components use the semantic names below. Raw hex stays in the token block at the top of `admin.css`.

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | `#f3f3f7` | `#0f0f23` | Page frame and navigation |
| `canvas` | `#ffffff` | `#0a0a1a` | Content area behind lists and records |
| `surface` | `#ffffff` | `#14142e` | Tables, fields, buttons, menus |
| `sunken` | `#f7f7fa` | `#14142e` | Table and group headers, progress strip |
| `hover` | `#f1f1f6` | `#191938` | Hovered row or button |
| `selected` | `#e8e8f0` | `#232349` | Selected row, tab track |
| `ink` | `#16162b` | `#ececf4` | Titles and values |
| `ink-2` | `#4d4d66` | `#bcbccc` | Supporting text |
| `ink-3` | `#66667f` | `#9494b8` | Labels and metadata |
| `line` | `#e4e4ec` | `#26264a` | Row lines and panel edges |
| `line-strong` | `#cdcdd9` | `#414168` | Fields and buttons |
| `accent` | `#08781a` | `#00e000` | Main action, good status, focus |
| `warn` | `#8a5600` | `#f9f964` | Flagged or incomplete |
| `bad` | `#b3261e` | `#ff7d7d` | Rejected, bounced, destructive |

The text and status pairs checked so far measure 4.57:1 or higher, including on selected rows. Check any new pair at 4.5:1.

## Type

IBM Plex Sans for the interface. JetBrains Mono for scores, counts and codes. Weights are 400 and 600.

Four sizes: 21px record title, 15px page and section titles, 13px body and controls, 12px table headers and numbers. Fields use 16px on phones so iOS doesn't zoom.

## Shape and spacing

- 4px radius on buttons, fields and rows. 6px on panels, tables and dialogs. Same as the homepage.
- Spacing steps are 4, 8, 12, 16 and 24px.
- Controls are 32px tall with a mouse and 44px on phones.
- Flat color only. No gradients. A shadow is for something floating above the page, plus the selected tab.

## Status

Show an icon and a word in the status color. No filled pills. Color never carries the meaning alone.

## Records

Each record type has one detail component built on `Detail`.

1. The title and status stay at the top.
2. The evidence scrolls.
3. A submission's decision buttons stay pinned at the top, under the title (`actions` on `Detail`). Email and Winners keep theirs at the bottom (`footer`).

One solid green button per area. Put the safest next step there.

## Check lists

Eligibility is the pattern. One bold verdict line, then every check in a fixed order with its label in the `Facts` column.

- Passed and informational rows use ink text with a colored or gray icon. Only problems and unfinished checks color the words.
- Add a second line only when it says what to do next.
- Something a judge might like to know but shouldn't act on is a gray note. It never changes the status.

## Rankings

Submissions has three tabs: Review queue, AI ranking and Judge ranking. `src/lib/adminRanking.ts` works out the places.

- A ranking uses one signal. Never break a tie with the other one: equal values share a place.
- The place number replaces the status icon. Status moves to the line under the title unless it's plain approved.
- Show the ranking's own value in bold, with the entry's place in the other ranking under it.
- Entries without a value go in their own group with no place. Rejected entries are never ranked.
- Search never changes a place, and neither does picking one judge.
- Judge names replace the builder line on each row. The Show who voted switch brings the builder and status back. The entry always lists its voters.

## Actions that need a second step

Sending email and deleting open a `Confirm` box in place. Focus starts on the safe answer. State what happens and who it reaches: "Send this email to 1 person now? This can't be undone." The confirm button repeats the action. Editing the message closes the confirm box.

Run changes through `useRun`. Save feedback shows as a short message at the bottom, with Undo when the change can be reversed. Errors appear beside the control and say what to do next.

Keep unsaved text in `useDraft`, so opening another record doesn't lose it. Tests, approvals and sends wait until edits are saved.

## Tables and phones

- Left-align text. Right-align numbers in the mono font.
- At 860px and below, each table row stacks into two columns. Only tab and filter rows scroll sideways. Put a long row of actions in `PhoneTools`.
- Record details fill the phone screen.
- Empty lists say why they're empty and what fills them.

## Charts

Site stats is the pattern: figures on top, one chart, then ranked lists with thin bars.

- `chart-1` is page views (`#08781a` light, `#0a9f1c` dark). `chart-2` is visitors (`#6a5fd8` light, `#8f86f0` dark). Both pairs pass the color-blindness and contrast checks. A color stays with its measure.
- One axis starting at zero, with round numbers. Text uses ink colors, never chart colors.
- Two or more series need a legend. Every chart has a tooltip and a "Show as a table" option.

## Access

- Judges see Submissions, Winners, Site stats and Users. Super admins also see Prizes and Email. The server checks this on every call.
- Every icon button has a label. Focus is always visible. Escape closes the top layer.
- Reduced motion turns every transition off.
- `Field` links its label and hint to the input. The hint is a description, never part of the name.
- `useKeepFocus` returns keyboard focus after a save, a confirm step or a decision. Don't move focus by hand unless a screen needs it.
- Input borders use `line-field`, which has 3:1 contrast. `line-strong` is only for buttons and dividers.
- If a button is locked, say why beside it.
- On phones an open record hides everything behind it from screen readers and takes focus. Back returns it to the same entry.
- A button whose words change with its state ("Vote", "Voted") doesn't also need `aria-pressed`.

## Adding a feature

1. Add the view to `AdminView` and `VIEWS` in `useAdminLocation.ts`, then one entry to `ADMIN_NAV`. `superOnly` hides it from judges. Check access in the Convex function too.
2. Render it in `AdminPage.tsx`.
3. Build it from `PageBar`, `Split` and `Detail`, or `PageBar` and a table.
4. Use existing tokens. A new color needs a new meaning and a contrast check in both themes.
5. Check 320, 390, 768, 1024, 1440 and 1920px in light and dark.

Phone tabs fit six sections, and all six are used. A seventh needs a More tab.
