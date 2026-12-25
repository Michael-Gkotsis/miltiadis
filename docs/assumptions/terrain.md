# Assumptions of the terrain analysis

What the application takes for granted when it says that a place is seen, hidden or steep. Together these choices are version 1 of the terrain model. The code names each where it applies it (`ASSUMPTION(<id>)`), and a changed choice gets a new id and the owner's approval.

An answer is a calculation from the heights in the open pack. It is not a promise about the ground: a new building, a felled wood, a parked vehicle, haze and darkness are not in it.

## TER-SAMPLE-V1: how heights between cells are read
The ground is a smooth surface through the heights at the middle of each cell. A sight line runs from the middle of the eye's cell to the middle of the target's cell, so each place moves by up to 0.71 of a cell. **Effect:** with 2 m cells a place is off by at most 1.4 m; a wall or ditch narrower than a cell may be missing.

## TER-CURV-V1: the round earth and bent light
The earth curves away, and the air bends light a little back towards it. Both are reckoned with by default: six sevenths of the drop of a sphere of 6,378,137 m. **Effect:** 7 cm at 1 km, 27 cm at 2 km, 6.7 m at 10 km. The bending of light differs with the weather; this is a usual middle value.

## TER-BLOCK-V1: what blocks a sight line
By default the ground and everything on it that the pack knows: buildings and trees, as solid as a wall. The eye and the target stand on the ground of their own cell, and these two cells never block. **Effect:** thin or leafless woods hide more here than outside. A pack without separate heights of buildings and trees has one surface alone, and the cards say that only these heights block. If that surface was measured from above (Copernicus, for example), roofs and tree tops are part of it.

## TER-OBJECT-V1: estimated buildings and trees
Where no survey gives their heights, buildings stand as solid blocks of the height in the map data, of 3 m for each floor, or of one typical height that the maker of the pack chose, and trees as solid blocks of the canopy map. Each question is worked out twice, over the ground alone and with these blocks. The ground alone decides what is dead ground and how large the margin is. **Effect:** what only they hide is called "probably hidden": within 2.5 km, 98 to 100 % of such places were hidden in five towns and farmlands with lidar heights. "Visible" is right for a third to a half in towns. Gaps under trees, leafless woods, sheds without an outline and buildings newer than the data are not known. A larger typical height hides more, also what can be seen ([ADR-0094](../decisions/0094-estimated-buildings-and-woods.md)).

## TER-MARGIN-V2: when an answer is uncertain
An answer is called uncertain when the smallest gap along the line is within half the vertical error that the worst source on the way states. A source is mostly wrong by much the same amount over a whole hillside, which moves the eye, the ground between and the target together; what is left between neighbours is far less than the stated error. **Effect:** with heights that are good to 0.1 m, a gap under 0.05 m is uncertain; with heights good to 2.4 m, one under 1.2 m. Against lidar heights of two open, hilly areas, "visible" from 30 m satellite heights was right for 94 to 97 % of the cells and "dead ground" for 99.9 % ([ADR-0064](../decisions/0064-uncertain-within-half-the-error.md)). "Visible" is least sure on flat ground. If a source states no error, nothing is called uncertain, and the card says that the error is not stated.

## TER-R2-OWNER-V1: one ray for each cell of a viewshed
A viewshed sends rays to every cell on the edge of its circle. A cell in between takes the answer of the ray that passes nearest. **Effect:** 99.6 to 99.9 % of cells get the same class as from a sight line of their own, and the rest err equally often both ways. For a place that matters, ask for the sight line.

## TER-BANDS-V1: coarser cells far away
Up to 2,048 cells from the eye a viewshed uses the finest heights. Beyond that each band doubles the cell, and the highest ground of a cell blocks for the whole cell. The quick first answer works the same way with cells eight times as large. **Effect:** far away the viewshed hides a little too much (up to about 0.5 % of cells), and hardly ever shows too much (under 0.04 %). There, trees block even where they are left out near by.

## TER-LEVEL-V1: which heights answer
An answer comes from the finest heights measured at the eye, or at either end of a line; better heights that were added count first. Where the way leads over coarser data, that data is used and gains no detail. A very long line may be answered from a coarser level. **Effect:** the cards name the cell size that was used.

## TER-EXPOSURE-V1: several places looked from at once
When it is counted by how many places each spot is seen, all of them are worked out in cells of one size: the finest heights at any of the places, or coarser ones when the places are many, far apart or look very far. What counts as seen is seen for certain by that many. **Effect:** on heights of 30 m nothing changes. On heights of 1 m a count may use coarser cells than one of the places alone, and then hides a little too much. The card names the cell size ([ADR-0081](../decisions/0081-several-viewsheds-counted-on-one-level.md)).

## TER-SLOPE-V1: how steep the ground is
Slope is worked out for each cell from its eight neighbours (Horn's method), on the bare ground, and sorted into 16 bands with fixed edges. **Effect:** steps and banks narrower than about two cells look gentler than they are.
