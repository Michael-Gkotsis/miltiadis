---
status: accepted
date: 2026-12-24
decision-makers: Michael Gkotsis (owner)
source: M1 plan sections 9.3, 13.1 (risk 5) and 13.3 (question 5); shared decisions 3.8 (no DR or PA id)
---
# Draw map labels with the bundled Inter font, without glyph files

## Context and Problem Statement
Map labels need Greek and Latin letters with no network. MapLibre usually takes pre-built glyph ranges from a server.

## Considered Options
- MapLibre draws the glyphs itself from a bundled font.
- Pre-built glyph ranges served from the application's own origin.
- A further font, Noto Sans.

## Decision Outcome
Chosen option: "MapLibre draws the glyphs from the bundled Inter", because Inter is already shipped and covers Greek (shared decisions 3.8), and the style then holds no `glyphs` and no `sprite`. The plan's proposal of Noto Sans was dropped; no font was added.

Glyph ranges stay the fallback if labels prove blurry or slow on real hardware.

### Consequences
- Good, because the style asks for nothing but the pack.
- Bad, because Greek labels have been checked by eye only in software rendering.

### Confirmation
`packages/app/src/renderer/shared/map-adapter/style/build-style.test.ts`: no `glyphs`, no `sprite`, one font stack.
