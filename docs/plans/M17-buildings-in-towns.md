# Buildings in the heights of towns: technical plan

**When.** Inside M2 ([shared decisions](00-shared-decisions.md) 2.23). T01, the measurement, is done; on 25 December 2026, 21:38 UTC, the owner chose to build buildings and woods as simple estimated blocks, tested only with data that costs nothing. The [design](../design/buildings-and-woods.md) of T02 is approved (22:07 UTC); where it differs from sections 2 to 11 below, it counts. That includes exit item 5, which holds on cells of the same size. It stands beside [M16](M16-neighbouring-packs.md), which it does not need, and best after [M18](M18-more-source-files.md), whose point clouds hold buildings. It carries the number 17 because the numbers M3 to M15 are cited throughout the plans.

**Why it exists.** Public 30 m heights hold no single building. Measured against laser heights of a dense city, "visible" was right for only 4 to 7 % of the points, while "dead ground" was right almost everywhere ([record](../progress/M2-use-test.md)). On 25 December 2026, 09:42 UTC, the owner chose "Add buildings after M2".

## 1. Outcome and scope

A pack of a town carries the heights of its buildings. Sight lines and viewsheds stop at them, and the planner sees how well those heights are known.

Woods belong to it since the owner's decision after T01. Out of scope: looking from a roof or an upper floor, the inside of buildings, and any claim that an estimated height is a measured one.

## 2 to 11. Design

- **What exists.** The format has a surface layer (steps of 0.25 m above the ground), and `TER-BLOCK-V1` lets it block a ray. Laser packs fill it today, and since M2 a planner's own surface model does (M02-T186). This milestone fills it from building outlines; the kernels stay as they are.
- **Cells.** A street is narrower than a 16 m cell, so outlines on such cells close whole streets. The measurement used 4 m cells. T01 finds the coarsest cell that still gives the result, with its cost in pack size, memory and time. How ground heights of 16 m and buildings of 4 m meet in one calculation is the main design question of T02.
- **What the planner already gave.** A surface model or a sorted point cloud ([M18](M18-more-source-files.md)) holds measured buildings. It comes before outlines, and only the ground that it does not cover is filled from them.
- **Exact packs** of 30 m heights already have cells of about 4 m (M02-T180), so T01 starts from that cell and measures what the buildings add to it.
- **Heights of buildings**, in this order: the height the source gives; its number of floors; an estimate for the area. The manifest says how many buildings came from each.
- **3D** (ADR-0073). Buildings stand on the ground as blocks of the height that the calculation uses, so a sight line is seen to pass over a roof or to end at a wall. An estimated height looks different from a known one; the mockup of T02 shows how.
- **Certainty.** An estimated height makes the edge of what is seen uncertain. T02 proposes how the margin takes this in; it is a model assumption and needs the owner's yes.
- **Both stand on the ground.** The observer and the target stand in streets and open places. A place inside an outline is said to be one.
- **Owner's yes when built**: any change of the pack format or manifest, a new model assumption, a new data source with its licence, and mockups of what the cards say.

## 12. Work breakdown

One branch `milestone/m17`, one pull request, then the owner's review.

| # | Task | Needs |
|---|---|---|
| T01 | Measure cells of 2, 4 and 8 m and three ways to give heights against laser heights of at least two cities: how often "visible" and "dead ground" are right, pack size, memory, time; report and go or no-go | M2 T35, M2 T188 |
| T02 | Design page and decision record: cells, the meeting of two cell sizes, the order of height sources, the margin; mockup of the cards | T01 |
| T03 | Outlines to the surface layer in the pack builder, with known answers on the synthetic town | T02 |
| T04 | `packs/make.sh` and "New pack from files" take building outlines with their heights; the description says where the heights came from | T03 |
| T05 | Sight line, viewshed and profile on such a pack: buildings in the section, the margin, a place inside a building | T02, T03 |
| T06 | Buildings as blocks in 3D, and the cards: what the pack knows of buildings, instead of the general warning | T05 |
| T07 | The measurement of T01 again with the finished application; journeys, budgets, READMEs, demo script | T04, T06 |

## 13. Risks, open questions and fallbacks

- Real outlines and heights are worse than those of the measurement, which came from the laser heights themselves. If T01 finds less than half of "visible" right with estimated heights, the work goes back to the owner.
- A pack of a town grows. If cells of 4 m do not fit the size and memory limits, only built-up areas get them.
- **Tests.** `test-strategy.md` section 7 has no row for this milestone; its allowance is asked for with those of M15 and M16 (M2 plan, Q9).
- Packs of towns made before have to be made again.

## 14. Exit checklist

1. On the synthetic town, sight lines and viewsheds equal the independent oracle, buildings included.
2. Against laser heights of at least two cities, the share of "visible" and of "dead ground" that is right is recorded, and is no worse than T01 promised.
3. The manifest and the cards say how many buildings have a height from the source, from floors and from an estimate.
4. A viewshed in a town pack stays within its time and memory budget.
5. In open country the results do not change by one byte.
6. In 3D a sight line that a building blocks ends at its block, and the height of the block is that of the calculation.
7. The journeys pass by mouse and by touch without a request to the network, and axe-core reports no violation.

**Demo script** (`docs/demos/M17-demo.md`).

1. Open a town pack and show what is seen from a street crossing; compare it with the same place in a pack without buildings.
2. Draw a sight line along a street and one across a block, and read the building in the section.
