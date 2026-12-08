---
# gstack: design-md-format=spec
name: CareAtlas
description: A working desk that produces a board paper. Calm, dense and exact in the planning views; finished and printed-looking wherever the board reads.
colors:
  primary: "#0B5F59"
  primary-hover: "#084944"
  on-primary: "#FFFFFF"
  primary-tint: "#E4F0EE"
  canvas: "#F5F6F4"
  surface: "#FFFFFF"
  desk: "#E6E9E7"
  rule: "#DDE2DF"
  rule-soft: "#ECEFED"
  text: "#17201E"
  text-muted: "#5A6663"
  need-none: "#E3E7E4"
  need-low: "#F6DDB4"
  need-mid: "#E4A050"
  need-high: "#B4560F"
  conditional: "#9A5200"
  conditional-tint: "#FCF1E0"
  error: "#B3261E"
  error-tint: "#FBEAE9"
  source-measured: "#7A8683"
  source-modeled: "#5B3D91"
  source-predicted: "#E4A050"
  source-placeholder: "#4F6590"
typography:
  display:
    fontFamily: Source Serif 4
    fontWeight: 600
    fontSize: 1.875rem
    lineHeight: 1.15
    letterSpacing: -0.005em
  document:
    fontFamily: Source Serif 4
    fontWeight: 400
    fontSize: 1rem
    lineHeight: 1.6
  heading:
    fontFamily: Inter
    fontWeight: 600
    fontSize: 0.9375rem
    lineHeight: 1.3
  body:
    fontFamily: Inter
    fontWeight: 400
    fontSize: 0.8125rem
    lineHeight: 1.45
  label:
    fontFamily: Inter
    fontWeight: 600
    fontSize: 0.6875rem
    letterSpacing: 0.04em
  figure:
    fontFamily: Inter
    fontWeight: 650
    fontSize: 1.5rem
    letterSpacing: -0.01em
    fontFeature: tnum
  mono:
    fontFamily: JetBrains Mono
    fontWeight: 400
    fontSize: 0.75rem
rounded:
  sm: 4px
  md: 6px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 40px
  control-height: 32px
  table-row: 32px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
    height: "{spacing.control-height}"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-default:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    borderColor: "{colors.rule}"
    rounded: "{rounded.md}"
  button-ghost:
    backgroundColor: transparent
    textColor: "{colors.text-muted}"
  input:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.rule}"
    rounded: "{rounded.md}"
    height: "{spacing.control-height}"
  status-proposed:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.full}"
  status-conditional:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.conditional}"
    borderColor: "{colors.conditional}"
    borderStyle: dashed
    rounded: "{rounded.full}"
  status-deferred:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-muted}"
    borderColor: "#AEB7B3"
    rounded: "{rounded.full}"
  panel:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.rule}"
    rounded: "{rounded.md}"
  table-row-selected:
    backgroundColor: "{colors.primary-tint}"
  alert-info:
    backgroundColor: "{colors.primary-tint}"
    borderColor: "#BCD9D5"
  alert-conditional:
    backgroundColor: "{colors.conditional-tint}"
    borderColor: "#E5C58F"
    borderStyle: dashed
  alert-error:
    backgroundColor: "{colors.error-tint}"
    borderColor: "#E7B8B4"
  paper:
    backgroundColor: "{colors.surface}"
    borderColor: "#D3D9D5"
  nav-link:
    textColor: "{colors.text-muted}"
  nav-link-active:
    textColor: "{colors.primary}"
---

# CareAtlas

## Overview

**Creative North Star:** A working desk that produces a board paper. A grants manager works in a dense, quiet instrument, and what comes out of it already looks ready for the board.

**The one thing to remember:** "It's ready for the board." Every choice below serves that.

**Product context:** CareAtlas is a planning workspace for a Mississippi state broadband grants manager. It helps decide which census tracts should receive wireline subsidies or cellular tablet kits to improve access to routine healthcare, explains the recommendation to a grant board, and tracks the result. Its peers are public-sector decision tools, public health map dashboards and broadband availability maps. It is a desktop-first web app (Next.js) in `frontend/`.

**Mode per surface:**
- Plan views (Discover, Allocate, Equity): Operate. Dense, fast, exact.
- Proposal: Read. A finished document.
- Evaluate: Operate, with every simulated value labelled.
- Atlas assistant: Operate. A side panel that never competes with the map.

**Reference sites:** None observed. Visual research was skipped by the user's choice. The map-above-table pattern and the four-to-five class legend follow CDC's published data-map guidance (https://www.cdc.gov/cove/data-visualization-types/general-map-guidance.html), found by search and not opened.

**Key characteristics:**
- A map, a detail panel and a table on one strict grid.
- Almost no colour, so the amber on the map is the first thing seen.
- Status readable in greyscale: solid, dashed, outlined.
- One serif page that looks printed.
- No shadows, gradients or decorative icons in the working views.

## Colors

**Strategy:** Restrained. One teal plus green-grey neutrals. Colour is reserved for meaning.

**Light or dark:** Light only. The tool is used at a desk in office light and projected in a board room. There is no dark theme.

Teal (`primary`) marks what can be acted on and what is selected: primary buttons, the active navigation item, links to a tract, the selected row (`primary-tint`). It is not used for decoration or for data.

The need scale (`need-none` to `need-high`) is the only data colour. It shows how far a tract's routine checkup rate sits below the state rate. Tracts at or above the state rate are neutral (`need-none`), so amber always means "below". The same amber family marks a below-state value in a table. Areas with no data are hatched, never coloured, so that missing data cannot be read as low need.

`conditional` is a darker amber used with a dashed border for anything waiting on verification. `error` is used for failures and, with a dashed border, for simulated values. The four `source-*` colours are 8px dots that say where a number comes from; a key for them is always on screen.

Neutrals carry a slight green cast so they sit with the teal. `desk` is the darker ground behind the proposal page.

## Typography

There are two registers.

**The instrument: Inter.** All interface text, tables and controls, at 13px with tabular numerals. Inter was kept at the user's explicit request. The tradeoff is that it is the most common interface face, so it gives the product no voice of its own; that job belongs to the serif.

**The document: Source Serif 4.** The proposal memo, view titles and step questions, and anything exported or printed. It comes from the world of reports and board papers, which is what the grants manager is producing. Use it upright; no italic display.

**Identifiers: JetBrains Mono.** Run, scenario and proposal IDs and GEOIDs only, so they read as references. Never for prose or for figures in tables.

All three are SIL Open Font License faces on Google Fonts. Load them with `next/font/google` (Source Serif 4 weights 400, 600; Inter 400 to 700; JetBrains Mono 400).

The scale is deliberately stepped: 11px label, 13px body, 15px interface heading, 24px figure, 30px document title. Levels differ by size, not only by weight.

## Layout

Desktop first, designed at 1440×900. A 46px header carries the brand, the two phases and the always-visible context (budget, scenario and run, scope). Below it, the workspace is one column with the assistant as a 340px collapsible panel on the right.

Discover puts the map and the detail panel side by side with the table beneath, all on the same edges. Tables use 32px rows so at least fifteen tracts show under the map. Panels are separated by 12px; content inside a panel uses 12px padding.

The proposal is the one intentional break: a single page about 68 characters wide, with generous 44px by 52px margins, sitting on the `desk` ground with its approval controls in a narrow column beside it.

Below 1180px the detail panel and the proposal's side column drop under the main content.

## Elevation & Depth

Depth is drawn with 1px `rule` borders and background steps (`canvas`, then `surface`). There are no shadows on panels, tables or controls.

The proposal page is the single exception: a soft offset shadow (`0 1px 2px` and `0 8px 24px`, both at 6% of the text colour) lifts it off the desk so it reads as paper. The methodology drawer may use one offset shadow on its leading edge.

## Shapes

`rounded.md` (6px) for panels, buttons and inputs. `rounded.sm` (4px) for small inline elements such as citation markers and tooltips. `rounded.full` only for status pills and step markers. The proposal page has square corners, like paper.

## Components

- **Buttons:** primary (teal fill), default (white with a rule border), ghost (no border, muted text). 32px tall, 28px in toolbars. Hover darkens the fill or border; `:focus-visible` shows a 2px teal outline offset by 1px; disabled is 50% opacity with a not-allowed cursor. One primary button per view.
- **Inputs and selects:** white, rule border, 32px. Invalid state uses an `error` border and a one-line message beneath.
- **Status pills:** Proposed is a solid teal pill, the conditional status a dashed amber outline, Deferred a grey outline. Each always carries its words. The conditional pill names its condition ("Needs coverage check") so the label explains itself. Never replace a pill with a coloured dot.
- **Source dots:** 8px circles (measured, modeled, predicted, placeholder), with conditional and simulated drawn as dashed rings. Each has the full explanation on hover, and the key stays visible in the tab bar. Spell the word out where it must not be missed, such as the Simulated banner on Evaluate.
- **Tables:** 32px rows, 11.5px muted headers, right-aligned tabular numbers, hairline row rules, selected row in `primary-tint`. Sortable headers show the direction.
- **Map:** neutral ground, white tract borders, dark county outlines, hatched uncovered counties, a legend with at most five classes, and a dark outline for the selected tract.
- **Alerts:** information in `primary-tint`, conditional in `conditional-tint` with a dashed border, failure in `error-tint`. State is carried by the tint and a bold first phrase, not by a coloured edge.
- **Paper:** the proposal page. Serif throughout, numbered citation markers that reveal their source, and a print stylesheet that removes the desk and the shadow.
- **States:** every data view has a loading skeleton, an empty state with a way out, an unavailable state that gives the reason, and a failed state that keeps the last saved result on screen.

## Do's and Don'ts

- Do use amber only for a checkup rate below the state rate, and keep everything else neutral.
- Do show status by shape and word together, so it survives greyscale printing.
- Do set anything the board will read in Source Serif 4, and everything the manager operates in Inter.
- Do label where a number comes from at the point of use, and keep the source key visible.
- Do show a rate and its distance from the state rate ("81.1%, 2.5 below") in place of a signed gap.
- Don't add shadows, gradients, coloured card edges or decorative icons to the working views.
- Don't use teal for data, or amber for anything except need and conditional states.
- Don't colour an area with no data; hatch it.
- Don't use the serif for table cells, controls or the assistant.
- Don't add a dark theme without revisiting the use scene.

## Motion

- **Approach:** minimal-functional.
- **Easing:** ease-out `cubic-bezier(0.16, 1, 0.3, 1)` to enter and exit, ease-in-out `cubic-bezier(0.65, 0, 0.35, 1)` to move, `linear` if constant; never ease-in on UI.
- **Duration:** 150ms for hover, press and control changes; 250ms for the methodology drawer and the assistant panel. Respect `prefers-reduced-motion`.
- **The one authored moment:** when a recalculation lands, the rows whose status changed are held in `primary-tint` for a moment before settling, so the manager sees what the new budget moved.

## Decisions Log

| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-12-08 | Initial design system created | Created by /design-consultation from the product context and search findings. Visual research and outside design voices were skipped at the user's choice. |
| 2026-12-08 | Inter kept for interface and tables | Requested by name in the design brief. Its lack of distinct voice is offset by the serif document register. |
| 2026-12-08 | Source Serif 4 as the document voice | The thing to remember is "it's ready for the board", so the proposal is set like a board paper. |
| 2026-12-08 | Single-hue need scale replaces the diverging blue-to-orange scale | Attention goes to tracts below the state rate. The cost is that tracts doing better than the state are no longer distinguished. |
| 2026-12-08 | Status by shape and word, never colour alone | Readable in greyscale print and by colour-blind readers. |
| 2026-12-08 | Light theme only | Used at a desk and projected in a board room. |
| 2026-12-08 | Tokens taken from the approved HTML preview | The AI mockup generator had no image API key, so `frontend/docs/design-system-preview.html` is the source of the values above. |
