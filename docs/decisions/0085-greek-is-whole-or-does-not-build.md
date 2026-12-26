---
status: proposed
date: 2026-12-26
decision-makers: the M2 build, for the owner at the close of M2
source: owner's yes to the Greek terms of 25 December 2026, 13:14 UTC; docs/plans/map-finish.md, section 6
---
# Greek for every text of the map part, held whole by the type check and by the journeys

## Context and Problem Statement
Until now a few windows had Greek and the rest showed English. A planner who works in Greek needs every text, one word for one thing, and no text that is cut off, though Greek is about a quarter longer. New texts come with every part, so what holds today has to be held for later parts too.

## Considered Options
- (a) A missing text shows English, and a report lists what is missing.
- (b) A missing Greek text does not compile, and the journeys look at their screens in both languages.
- (c) As (b), with a journey of its own that walks through all screens for this alone.

## Decision Outcome
Option (b).

- **Words:** `docs/glossary/el-terms.csv` has one Greek word for one thing. The messages and the guide use it. `owner` marks what the owner approved, `provisional` what still waits for that.
- **Whole:** `resources-el.ts` has the type of the English messages, so a missing file or key stops the type check. The chapters of the guide are files, not messages: `guide.test.ts` fails when a chapter or a section is missing, or a label that it names has no Greek. `i18n.test.ts` also finds keys that English lacks, and a message that does not take the same arguments.
- **Loaded when needed:** the Greek messages are a chunk of their own, so the start of the application in English carries none of them.
- **Chosen:** the Display menu offers English and Ελληνικά, each by its own name. It is the setting `ui.locale`, and it takes effect at once: the names on the map, the texts of React Aria and open windows follow. A copied position keeps the short Latin name of its system, `TM87`, which go-to reads back, and the notice after copying shows it as it was copied. Elsewhere the screen and the printed sheet say ΕΓΣΑ87; the list of systems adds the English name in brackets.
- **Not cut off:** `expectAccessible`, which 19 of the 20 journeys call on their screens, now also goes through both languages and looks at the texts of the page (`e2e/fixtures/clipped.ts`), but not at those inside a drawing (SVG, canvas) or below the edge of a part that scrolls. It finds a text that a box cuts off, that stands out of its button or that leaves the window. A text may end in dots if its `title` holds the whole of it, as a long marking of map sheets does in the status bar; the list of the sheets also shows that one whole.

### Consequences
- Good, because a part that adds an English text has to bring the Greek one with it.
- Good, because a new screen is looked at in both languages without a further test.
- Bad, because the journeys take some seconds longer, and those that compare pictures of the map to the pixel, or race a running build, ask for one language on some screens (five calls): names that are written anew stand a fraction of a pixel aside.
- Bad, because a component whose `key` is a translated text is made anew when the language changes and forgets what it was doing. The two lists where this mattered now use names that stay.
- Option (a) is what we had: nobody noticed what was missing. Option (c) needs one more journey for screens that others open already.

### Confirmation
`tsc --build` in `pnpm check`, `i18n.test.ts`, `guide.test.ts`, `glyph-coverage.test.ts` (every letter has a glyph in the fonts we ship) and the journeys. The journeys run in the window that the application opens, 1280 by 800, which is as narrow as a window can be. The plan asked for the smallest window, 1280 by 720: all 20 journeys were started once in it for this decision. 17 passed; three stop at a step where they also stop without Greek, so their later screens were not looked at in that window (evidence of M02-T155). It is not done on each run, because another height would mean another window than the one people start with.
