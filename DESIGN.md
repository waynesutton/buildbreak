---
version: alpha
name: Build Break
description: Visual rules for the Build Break event site and its promotional artwork.
colors:
  sky-void: "#0f0f23"
  sky-surface: "#14142e"
  sky-surface-hover: "#191938"
  sky-inset: "#0a0a1a"
  border-focus: "#00e000"
  terminal-green: "#00e000"
  terminal-green-hover: "#29f029"
  terminal-echo-1: "#088018"
  terminal-echo-2: "#085016"
  star-gold: "#f9f964"
  star-gold-dim: "#a1a14a"
  signal-error: "#ff6b6b"
  ink-primary: "#ececf4"
  ink-secondary: "#bcbccc"
  ink-tertiary: "#8a8ab0"
  ink-muted: "#64648e"
  ink-on-green: "#09120a"
typography:
  mono:
    fontFamily: JetBrains Mono
  sans:
    fontFamily: IBM Plex Sans
rounded:
  sm: 4px
  md: 6px
spacing:
  "1": 4px
  "2": 8px
  "3": 12px
  "4": 16px
  "5": 20px
  "6": 24px
  "8": 32px
---

## Overview

Build Break is a virtual build event from Convex. The site pairs a midnight terminal with a weekly prize calendar. The stacked pixel lettering identifies the event. The lid of each prize box shows where that week stands.

## Colors

Use midnight for the page, a lighter shade for panels and the darkest shade for editable fields and timer cells. Keep the stars dim behind the content.

Use terminal green for the wordmark, primary actions and selected weeks. Put dark ink on solid green. Switch to the brighter green on hover. Reserve the darker green echoes for the lettering.

Set the event date, week stars and pending states in gold. Pair each state with text. Use the error color for a failed action or rejected entry and tell the reader what to change.

Set titles and entered values in primary ink. Use secondary ink for explanations and tertiary ink for metadata. Reserve muted ink for details the reader can skip.

## Typography

Use the stacked pixel artwork for the event name. Keep its proportions, gaps between letters and offset outlines. Use the compact initials for browser tabs and app icons.

Set headings, field labels, links and controls in JetBrains Mono. Use bold for the week label and regular weight for its supporting text. Use tabular digits in timers so a tick never pushes the unit sideways.

Use IBM Plex Sans for paragraphs, consent text and project summaries. In the judges list, give the name more weight than the handle and company. Keep the handle underlined.

## Layout

Center the main column. Give the event details more room than the signup form. Stack the form below the introduction when the split stops fitting. Keep the date close to the wordmark.

Read the schedule in calendar order. On wide screens, give the weeks equal columns in a shared band. At intermediate widths, let the final week span the row. On a phone, stack the weeks and bring an expanded prize into view.

Follow the schedule with the partner grid, then the judges. Keep white partner marks at their natural proportions. Crop portraits to circles and let names wrap. Align footer links to the right without a line above them.

Use a narrower column for submissions and profiles. Let the gallery add columns as space permits. Wrap long project titles and links inside the card.

## Elevation & Depth

Use subtle borders between weeks, default borders around forms and stronger borders on hover. Dim the page behind the login dialog and keep its close control visible.

Keep the white graph paper inside the schedule artwork. Use the dark blueprint treatment in the expanded prize panel. Draw the grid with thin lines. Keep the rest of the interface flat.

## Shapes

Use the smaller corner radius on fields, action buttons and logo tiles. Use the larger radius on panels, project cards and dialogs. Keep the square pixel ends on the wordmark and cursor.

## Components

**Weekly prizes.** Show a lock on a closed box, an open lid and spark for the current week, and an empty open box for a past week. Keep the state legible without motion. Leave unreleased prize names out of visible text and accessible labels.

Make a week a button only when it opens a panel. Connect the button to that panel and expose its expanded state. Switch the action from open to close when the panel appears. Keep the final week’s paired stars without changing its subtitle color.

**Forms.** Keep a visible label above each field. Give the handle prefix space outside the entered value. Keep the update checkbox separate from partner consent. Show keyboard focus on the visible checkmark box. Give submit buttons a gold focus ring and fields a green focus edge.

**Project cards.** Keep screenshots at a common ratio. Place the title and summary above the author. Align project links at the bottom so visitors can scan across a row. Pair profile decisions with their written status.

**Motion.** Use the terminal cursor beside the date. Reserve the moving lid and spark for a live prize. Honor reduced motion by showing the resting state and opening the panel immediately.

**Asset downloads.** Lead with event images and select the Luma cover on arrival. Keep the preview, dimensions and download link in sync. Reserve room for the selection star so the other controls stay put.

## Do's and Don'ts

Center the Build Break wordmark below the weekly stars on the Luma cover. Leave dates to the event listing. Put dates and the site address on the social square. Keep the open prize box beside the wordmark in wide artwork and link previews. Leave the Convex logo off the event images.

Keep the palette flat. Do not add gradients. Do not use emoji in place of the pixel stars, prize art or controls.
