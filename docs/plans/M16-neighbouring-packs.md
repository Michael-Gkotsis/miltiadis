# Neighbouring packs as one map: technical plan

**When.** Built between M2 and M3, before M3 fixes that a scenario names one pack. Whether it comes before or after M15 is the owner's choice; neither needs the other. It carries the number 16 because the numbers M3 to M15 are cited throughout the plans.

**Why it exists.** On 25 December 2026, 06:18 UTC, the owner chose "One map, plus joining packs" at Stop B of M2. The ways, their cost and the rules are in [the design](../design/neighbouring-packs.md); this plan does not repeat them.

## 1. Outcome and scope

A planner opens a library folder of packs and sees the whole region as one map: every pack outlined, the packs near the screen drawn in full, a coarse overview between and under them. One pack is the working pack; choosing another switches. Packs that touch or overlap can be joined into a new one of up to 100 by 100 km, in which every calculation crosses the old border.

Out of scope: a calculation across packs that are not joined (way (c) of the design), and a pack above 100 by 100 km.

## 2 to 11. Design

The design page holds the drawing of many packs, overlaps, zones, joining and the overview. In addition:

- **Memory.** The limits of M02-T30 hold for all packs together. Task T01 measures them with 1, 3 and 8 packs before anything else is built. If memory grows with the number of packs, the design goes back to the owner.
- **3D** (ADR-0073). The ground is raised over every pack that is drawn, by the one source of heights of T03, with no wall or gap where packs meet; the overview raises it between them. The tests of T03, T04 and T08 look at both modes, and T01 measures both.
- **A join says what it did.** The manifest of a joined pack names its parts. Heights of parts in one zone with the same cells on the same lines are copied bit for bit; others are resampled, and the stated error of the pack grows with it. Two parts that measure from different references of the sea are put together as "New pack from files" does, and the description says so.
- **A calculation at the edge of the working pack** is marked as cut off, and offers a joined pack or the other pack.
- **Owner's yes when built**: each new request between the window and the core, manifest version 3 for the overview, the raised mount limit, and mockups of the outlines, of switching and of joining before their screens are built.

## 12. Work breakdown

One branch `milestone/m16`, one pull request, then the owner's review.

| # | Task | Needs |
|---|---|---|
| T01 | Measure memory and frame times with 1, 3 and 8 packs open as they are drawn today and with one set of sources; report and go or no-go | M2 T30 |
| T02 | Mockups for the owner: outlines and switching, the overview, joining on the area screen, a calculation that is cut off | T01 |
| T03 | One set of map sources: the tile protocol asks the pack that covers a tile; packs near the screen open, distant ones closed; the mount limit | T01 |
| T04 | Tiles that a frame edge crosses: pixels by pack, features cut at the edge; the order of packs that overlap | T03 |
| T05 | The working pack: outlines, switching by mouse and by touch, a drawing that lies over several packs, coordinates by the zone under the pointer | T02, T03 |
| T06 | Calculations at the edge of the working pack: marked as cut off, with the way on | T05 |
| T07 | The overview pack: manifest version 3, its format page, `packs/make.sh`, refused for calculations | T02 |
| T08 | The overview on the map, under and between the packs | T04, T07 |
| T09 | Joining heights: copy bit for bit in one grid, resample otherwise, added heights taken in; the stated error | M2 T26 |
| T10 | Joining roads, names, contours and pictures by the rule of T04 | T04, T09 |
| T11 | "Join packs" in the window: packs as files of the area screen, blank ground shown before building | T02, T09, T10 |
| T12 | Journeys, budgets with 8 packs, decision records, READMEs, demo script | T05, T06, T08, T11 |

## 13. Risks, open questions and fallbacks

- Memory grows with the packs although the sources are shared: fewer packs in full, the rest as overview.
- **Tests.** `test-strategy.md` section 7 has no row for this milestone; its allowance is asked for at the start, together with that of M15 (M2 plan, Q9).
- Two packs of one ground from different sources disagree at the border. The seam is measured as for better heights and shown, never smoothed.

## 14. Exit checklist

1. Around a former border, sight lines, viewsheds, slopes and profiles in a pack joined from parts of one grid equal, byte for byte, those of a pack built over the same ground at once.
2. A join of parts with other cells or of two zones states a larger error, and its heights lie within that error of the parts.
3. With 8 packs open, memory stays within the limits of M02-T30 and `map.pan-zoom.base-layers` stays within its budget.
4. No feature is drawn twice and no gap shows where two packs overlap or touch, flat and in 3D.
5. A calculation that the edge of the working pack cuts off says so.
6. The journeys pass by mouse and by touch without a request to the network, and axe-core reports no violation.

**Demo script** (`docs/demos/M16-demo.md`).

1. Open a folder with the packs of a region, look at all of it, then zoom into one and choose a place in the next.
2. Show a viewshed that the edge cuts off, join the two packs, and show it whole.
