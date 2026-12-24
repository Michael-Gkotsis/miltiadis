# What M1 as it was built means for the later milestones

Checked on 24 December 2026, at the owner's request, on `milestone/m1` at c165f45: the changes and the polish of M1, and the pack decisions of ADR-0057, against the plans of M2 to M15. The aim, in the owner's words: the changes of M1 must not affect the quality of the other milestones.

**Result.** No exit item, speed budget or test floor of a later milestone was lowered. M1 needs no change for them before it closes. Four things can still cost quality if nobody acts; they come first below. The rest is folded into the plans.

## Can cost quality if left alone

| # | Finding | Hits | What to do |
|---|---|---|---|
| 1 | M1 closes without speed figures from the reference laptop (M01-X06, X07, M00-X09 stay open, the owner's decision). Until that run, nobody knows whether the map with its drawings holds 60 frames a second there | M2, M3 (choice of symbol path, M03-T14) | The run is made when the owner is at the laptop. It has to come before M03-T14 |
| 2 | M15 has no tests or journeys of its own in `test-strategy.md` section 7: sheet import was inside M1's row, and M1 used 100 of its 110 tests and all 4 journeys on other things. All 40 journeys are given out. M2's new pack tasks were not counted either, nor what the decisions below add to M3, M4 and M6 | M2, M3, M4, M6, M15 | M2 question Q9: the owner decides on the allowances at the start of M2; until then no milestone tests less |
| 3 | Saved drawings could have made a scenario "changed", which blocks a run and parts it from its batches | M9, M13, M14 | Settled: drawings are a file outside the content hash (M3 section 3.2) |
| 4 | M1's plan (5.4) limits the map tiles kept in memory for each source; the code sets no limit, so memory grows with the window and would grow with the number of packs. No plan loads tiles just outside the screen ahead | M2, neighbouring packs | M02-T30, shared decisions 2.17 |

Checked and in order: the first script that the window loads is 417,393 of its 450,000 bytes, so M1 left room for the later screens.

## Decided by the owner on 24 December 2026

| Finding | Decision | In the plans |
|---|---|---|
| M1's drawings carry labels, colours and texts, and no plan saved them | Saved with the scenario from M3; can become a tactical graphic in M4 | M3 sections 1.2, 3.2, 3.3, 3.7, T25; M4 question 7 |
| `L`, `R` and `B` are used by M1 and were planned for line of sight, route and bookmark | The later tools get them; M1 moves its own keys before it closes (`docs/design/keys.md`) | Shared decisions 2.16; M2 Q7; M5 question 4; M12 |
| The chosen coordinate system reached only M1's tools | Used everywhere, also in print, and named | Shared decisions 2.16; M3 question 8; M4 question 7; M6 question 7 |
| GDAL, zipped packs, neighbouring packs | ADR-0057 | M2 section 1.6, T26 to T29; M14; M15 |

## Folded into the plans without a decision

| Finding | In the plans |
|---|---|
| The rules for drawing that the owner asked for (nothing over the ground being drawn on, every action on a key and in the pointer menu, middle button pans) hold for every later map tool | Shared decisions 6.3 |
| Only one feature can claim a drag on the map; M2's handles and M3's symbols need it too | M2 section 13.3, M3 section 13.2 |
| M2 writes the guarded zip reader first; M3 reuses it | M2 section 1.6, M3 section 13.2 |
| M4 would write M1's drawing steps a second time; its Text and areas resemble M1's; the thumbnails must hide M1's drawings | M4 section 13.4 |
| Blue and red drawings are not friendly and hostile | M4 section 13.4 |
| The key `A` accepts a request in M10's panel and is the Area tool on the map | M10 |
| M14's installer check refused any GDAL file; the Debian package is made by us (ADR-0055), not by electron-builder | M14 |

## Second check, with the line tools

Checked the same day at 8cfc12e, by an independent reviewer as well: lines along roads, curved or bent, fixed angles, label styles, the new keys. For the later milestones:

| Finding | Hits | In the plans |
|---|---|---|
| A saved line needs its shape, bends, label style and the way that was found, with the pack it came from; looked up again, its length could differ | M3 | Section 3.3, T25 |
| The road and curve code lives in one feature, and another feature may not import it | M4, M12 | M4 section 13.4, M12 task 11 |
| A line along roads can be taken for a planned route | M5 | Section 13.3, question 5 |
| Print needs the italic face, label sizes in points and the words "along the map's roads" | M6 | T17 |
| Single letters work wherever the focus is, with no switch | all | Shared decisions 6.3, M3 T19 |

M1 changed what it had to before it merged (ff2893e): a leg without a road no longer claims one, and a 90 km line is matched in half a second without holding the interface.

## Open, for the start of M2

- Which GDAL build ships: GEOS (LGPL) and the size (M02-T27).
- Whether the application converts elevation files in another projection itself (M2 Q8).
- The test allowances (M2 Q9).
- Three accepted records read differently now and are edited only with the owner's word: ADR-0044 and ADR-0054 say that GDAL is not shipped (ADR-0057 replaces that), and ADR-0058 says that a line has the same way at every zoom, while the first look takes its reach from the zoom.
