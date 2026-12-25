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
Tried on 25 December 2026 with Electron 45.8.2 on Linux, in the built application, without a network:

- Greek letters come out in the page, in the title and in a header of `printToPDF`; letters stay text.
- 26 pages of A3 with a picture of 300 dots per inch each were saved in one second. The pictures go into the file as they are, so it has their size (134 MB with the test's noise). All processes together went from 0.7 to 1.9 GB for that moment.
- A line of 100 mm measured 100.1 mm (at 100 dots per inch) after the printing system of Linux, for a wide A3 and a standing A4. The print dialog opens over a window that is not shown.
- The application ends when its own window closes, though the hidden one is open.

Not tried: Windows, and a printer that puts ink on paper.

A unit test of the window's options; a unit test of the job. With M02-T145 the zero-request test covers a print, and a journey saves a PDF.
