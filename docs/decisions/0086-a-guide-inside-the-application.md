---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: owner's words, 25 December 2026, 14:03 and 14:04 UTC, and card with pictures, 14:07 UTC; M2 plan, T160 to T162
---
# Keep the guide inside the application, as Markdown that takes labels and keys from the application

## Context and Problem Statement
The owner wants a guide inside the application, opened by buttons, that teaches all of it and says in full how to make map packs: files, formats, heights, drone surveys. It must work without a network, exist in English and Greek, and stay true while the application changes.

## Considered Options
- (a) A PDF or web page beside the application.
- (b) Chapters as message files or components.
- (c) Chapters as Markdown files, read by a small parser of our own, in which every button and key is a mark that the application's own messages and shortcuts fill in.
- (d) The same with a Markdown library.

## Decision Outcome
Option (c). A reader follows a step while doing it, so the guide opens beside the map, and over the whole window for reading and looking things up. A name in the guide cannot differ from the button, in either language, because it is the same message. The chapters use so few marks that a library would bring more code than it saves, and a new dependency.

- **How it is written:** a section answers one question or does one task, begins with doing, says how to get out when it goes wrong, and folds technical details. This follows the research on short manuals (Carroll), Diátaxis and the rules for help texts of the Nielsen Norman Group and Microsoft.
- **Both ways:** windows and cards link to their section, and a button in a chapter starts the tool. Both sides meet in `shared/guide-door`, since a feature may not import another one.
- **Size:** the chapters and what shows them are a chunk of their own, loaded when the guide is first opened.
- **What it describes:** only what the application does. A change of a tool changes its section in the same pull request.

### Consequences
- Good, because a chapter with a mark, a link or a picture that leads nowhere fails a test.
- Bad, because the sentences round the marks can still grow old; the review of a change has to look at its section.
- Making heights out of drone photographs is described from the documentation of other programs, not done by the application.

### Confirmation
`features/guide/guide.test.ts`: every chapter, the shortcuts that the chapter of the keys names, the parser and the search. The startup journey opens it by mouse and by touch.
