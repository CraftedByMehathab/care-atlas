# Brand

CareAtlas is a calm, public-sector planning tool. It should read like a careful staff report, not a sales page.

The shadcn setup came from preset `b312zq0EXg` with Tabler icons. The colors, fonts and small radius are set by hand: Stone neutrals and a deep teal primary. The exact values live in `app/globals.css`. Use its tokens, never raw colors.

## Fonts

From Google Fonts through `next/font`:

- **Headings and body**: Instrument Sans
- **Numbers, tables, GEOIDs and citations**: JetBrains Mono, with tabular figures

## Colors

- **Primary**: deep teal (`primary`), for buttons and the brand
- **Citations and links**: `citation`, teal, lighter in dark mode so it stays readable
- **Funded or increase**: `positive`, green
- **Deferred, decrease or error**: `negative`, red
- **Conditional, needs verification or warning**: `warning`, amber
- **Ineligible or unavailable**: `muted-foreground`
- **Neutrals**: Stone (`background`, `card`, `muted`, `border`)
- **Charts**: `chart-1` to `chart-5`: teal, navy, amber, purple, gray. Use them in that order for peer series.

Never use color alone. Pair every status color with a text label.

## Surfaces

- Light and dark mode from `prefers-color-scheme`
- Light neutral surfaces with generous spacing and readable tables
- Rounded cards with no outline
- In the later workspace: main view with a collapsible Atlas panel beside it, and budget, geography and scenario always visible

## Numbers and labels

- Money: $2.0M in summaries, $1,400,000 in tables. Amounts come from integer cents.
- Gaps and differences in percentage points: +4.2 pp, −20 pp. Shares as percentages: 60%.
- Show units and denominators: "30 of 50 enrolled households".
- GEOIDs as 11-digit strings, county FIPS as 5-digit strings
- Label values at the point of use: **Hypothetical**, **Illustrative**, **Modeled**, **Predicted** or **Estimated**.
- Describe model drivers as associations. Before-and-after changes are descriptive, not causal.

## Avoid

- Borders on one edge of a panel, and thin lines across the top of the page
- Gradients, shadows and emojis
- Teal `primary` as text in dark mode; use `citation` instead
- Stock photos of people. Use simple diagrams or real interface previews.

## Tone

Plain US English, like a program analyst's note. Short labels, no jargon, no exclamation marks, no promises of health outcomes.
