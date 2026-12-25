---
status: proposed
date: 2026-12-25
decision-makers: the owner for the reader (card of 25 December 2026, 21:35 UTC); the M2 build for the window, for the owner at the close of M2
source: docs/progress/M15-reconcile.md, "The PDF reader, checked for compromise"
---
# Read PDF files with pdf.js in a hidden window that can reach nothing

## Context and Problem Statement
CorelDRAW and LibreOffice Draw save a map as PDF. GDAL's readers of PDF were left out of the application for their size, licences and faults. A PDF of another person is a hostile file until shown otherwise.

## Considered Options
- (a) pdf.js in a hidden window without access to anything.
- (b) pdf.js in a worker of the main window, or in a Node process.
- (c) A native reader (PDFium, MuPDF, Poppler) in the process of the pack builder.
- (d) No PDF: planners save pictures.

## Decision Outcome
Option (a), with `pdfjs-dist` 6.5.438, exactly pinned. It is the second exception to the rule of one window (STD-SEC-01), after ADR-0083, with these limits: not shown, sandboxed, isolated, no preload, no channel, no navigation, no new window; a session in memory that answers only for the reader's own files and the one document. The reader runs without scripting, without forms and annotations, and without the module that would run scripts of a document, which is not shipped.

Main calls three functions of its page and checks each answer. It takes a drawn square only when it begins as a PNG of the right size, and GDAL may read it only as a PNG. The page is drawn in squares of 2,048 pixels, always on white. The window ends with the file, when the planner cancels, and when its process dies, as it does without memory; the planner is then told, and the application goes on. There is no time limit: a sheet may honestly take a minute, and a page that never ends keeps the window drawing until the planner cancels.

### Consequences
- Good, because a fault in the reader reaches a page that has no files, no network and no project.
- Good, because the planner chooses among the layers of a PDF, page and sharpness.
- Bad, because a sheet with a large aerial photo takes up to 2.7 GB for some seconds. The window is given what the machine can spare; above that the sharpness is reduced, and the window says so.
- Bad, because pdf.js has to be followed: each release is checked with the `dependency-check` skill.
- Option (b) puts the reader beside the project or gives it Node. Option (c) brings native code with a long list of faults, under licences that partly do not fit. Option (d) loses sharpness and layers.

### Confirmation
`pdf-window.test.ts` holds the locks and what hostile documents and wrong answers lead to. The network log of the journey `map-sheets` holds no request. Not tried: a PDF made by CorelDRAW, since no openly licensed one was found, and Windows.
