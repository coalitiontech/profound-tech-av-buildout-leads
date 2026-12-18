# Design brief: Profound Technologies

Rolled 2026-12-17 by lead-gen-demo/scripts/design-roll.mjs (seed 677774812). Demo number 5 in this machine's history.

| Axis | Pick | What it means |
|---|---|---|
| Layout archetype | `topbar-split` | Filters in one bar under the header, list on the left (about 45%), the selected record always open on the right. |
| Surface | `paper` | Plain white page, 1 px warm-grey rules. |
| Density | `standard` | Rows about 42 px, 13.5 to 14 px text. |
| Grade treatment | `square-chip` | Small square chip per grade: A accent fill, B ink fill, C light fill, D outline. |
| Figures | `sentence` | A single sentence of counts under the title, numbers in the display face. |
| Detail view | `split` | Persistent pane beside the list. |
| Charts | `small-multiples` | Small multiples of leads per day by source on the Sources tab. |
| Corner radius | `0` | Square corners everywhere. |
| Signature element | `postal-label` | The mailing address in the record shown as a postal label preview, ready to print. |
| Fallback type | `Instrument Serif / Instrument Sans` | Instrument pair; serif only at 22 px and up. |

## Apply it

1. Pull the client's fonts and colors from their site (references/design.md, section 2). They replace the fallback type and tint the surface. Log each value in DESIGN-AUDIT.md.
2. Rewrite web/view.js for the `topbar-split` archetype. web/core.js stays as it is.
3. Write app.css tokens first (ink, text, muted, accent, accent-ink, rules, surfaces, fonts, radius 0 px, row height for `standard`), then components.
4. Spend boldness only on the signature element: The mailing address in the record shown as a postal label preview, ready to print.
5. Run slop-check, render at 1440, 1100 and 390 px, run impeccable critique, fix, look again.

If the brief fights the client's brand or the user's request, the brand and the request win. Note the override in DESIGN-AUDIT.md.
