---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: owner's card of 25 December 2026, 12:55 UTC; M6 plan sections 4.10 and 7; docs/plans/map-print.md
---
# Lay printed pages out in a hidden window without script, from M2 on

## Context and Problem Statement
M6 planned a hidden window that turns documents into a PDF. The printed map needs the same in M2. The rule of one window (STD-SEC-01) stands against a second one.

## Considered Options
- (a) A hidden window that main makes for each job, with a static document.
- (b) `printToPDF` of the main window with a style for paper.
- (c) A library that writes PDF.

## Decision Outcome
Option (a), as M6 planned it, brought forward. It is an exception to the rule of one window, with these limits: not shown, sandboxed, isolated, no script, no preload, no navigation and no new window; a session in memory that answers only for the document of the job, under a token that serves once; a content policy that allows only that document's own styles, fonts and pictures. The window ends 30 s after its last job.

Up to five channels: begin a job, hand over a page, save the PDF, send to the printer, cancel.

### Consequences
- Good, because the main window keeps its map and state while pages are laid out.
- Good, because letters stay letters in the PDF, and no dependency is added.
- Good, because M6 reuses it for orders and products.
- Bad, because a second window costs about 100 MB while it lives.
- Option (b) would disturb the map and needs its page rules in the application's own style. Option (c) adds a dependency and a second way of drawing.

### Confirmation
A unit test of the window's options; the zero-request test covers a print; the print journey.
