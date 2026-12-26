# Terrain tools

These tools calculate with the heights in the open pack. They are off while no pack with heights is open.

## Is one place seen from another? {#sight}

{{tool:sight}} draws a line between two places and says whether the ground is in the way. If the pack has [heights of roofs and trees](#heights/which), they count too.

1. Press {{key:sight}}, or open {{top-bar:words.measure}} at the top and press {{tool:sight}}.
2. Press the place of the eye, then the place it looks at. They become **A** and **B**. They can be up to 30 km apart.
3. In the card, set {{terrain-tools:fields.eye}} and {{terrain-tools:fields.target}}. A standing person's eye is about 1.7 m up.
4. Drag **A** or **B**. The answer follows while you drag.

{{start:sight}}

If B is hidden, the line is dashed from the first thing in the way, and the card says how high B would have to be to be seen.

The card also gives the bearing in degrees and mils, and how far the line points up or down.

To see where the line meets the hill, [look at it in 3D](#relief/sight).

> **Uncertain** means that the gap is smaller than half the error of the heights. Treat it as not known.

{{terrain-tools:menu.sight}} and {{terrain-tools:menu.view}} in the menu of a place start there at once: right click it, or hold a finger on it.

## Read the heights along a line {#profile}

1. Press {{key:profile}}, or {{tool:profile}}.
2. Press the first place, then the second.
3. Move the pointer along the graph. A dot on the map shows the same place.

{{start:profile}}

To see the heights along a way that you drew, right click it, or hold a finger on it, and choose {{terrain-tools:menu.profile}}. The steepest part is red in the graph and on the map.

## Use the graph {#graph}

| To do this | How |
|---|---|
| Read one part | Drag along the graph, or press {{terrain-tools:part.choose}}. You read its length, the difference of height and its slope |
| See the true steepness | {{terrain-tools:scale.button}} draws heights as large as lengths |
| See how steep each part is | {{terrain-tools:grades.button}} colours the graph by class of slope, and says how long each class is |
| Read it as figures | {{terrain-tools:table.show}}: up to 21 places along the line. The CSV file has every height |
| Use it elsewhere | {{terrain-tools:save.button}} gives the graph as a PNG picture, or every height as a CSV file for a spreadsheet |

The strip under the graph says what kind of ground the line crosses.

## What can be seen from a place {#view}

1. Press {{key:view}}, or {{tool:view}}.
2. Press the place of the observer.
3. In the card, set {{terrain-tools:fields.eye}}, {{terrain-tools:fields.target}} and {{terrain-tools:fields.range}}. The range goes up to 30,000 m.

{{start:view}}

A coarse picture comes at once and the exact one replaces it. {{terrain-tools:view.stop}} ends a long one, and the map keeps what was worked out until then.

| On the map | Meaning |
|---|---|
| Green: {{terrain-tools:view.seen}} | A target of this height is seen here |
| Orange dots: {{terrain-tools:view.marginal}} | Too close to call with these heights |
| Grey stripes: {{terrain-tools:view.hidden}} | Something in between hides the target |
| Broken stripes: {{terrain-tools:view.probablyHidden}} | Only a building or trees of estimated height hide it |
| {{terrain-tools:view.unknown}} | The pack has no heights here |

{{terrain-tools:view.showHidden}} hides the grey, so that the map stays readable. {{terrain-tools:strength.viewshed}} makes the colours fainter.

> For a place that matters, check it with {{tool:sight}} too. It follows that one line exactly.

If the range reaches over the edge of the pack, the card says how much is missing and [leads on](#several-packs/edge).

## What several places see together {#several}

1. Get the viewshed of the first place, and press {{terrain-tools:view.several}} in its card. It is kept, and all kept viewsheds that are not hidden are counted with it.
2. Press {{terrain-tools:several.add}}, then the next place on the map, or one that you kept.
3. Read the colours: they say whether nobody, one, two, or three and more of the places see a spot.
4. Press the name of a place in the card to leave it out.

Each place keeps its own eye height and range. Up to 64 places can be counted together.

## What is seen from a line, and of a line {#along}

Draw a line first. Then right click it, or hold a finger on it.

| Choose | You learn |
|---|---|
| {{terrain-tools:menu.seenAlong}} | What someone sees who goes along it. {{terrain-tools:along.one}} follows a slider; {{terrain-tools:along.whole}} shows from how much of the line each spot is seen |
| {{terrain-tools:menu.seenFrom}} | Which parts of the line an observer sees. Press the place of the observer next |

> For the whole line, the view is worked out at up to 32 places on it. The card says how far apart they are. What lies between them was not looked at.

## See how steep the ground is {#slopes}

Open {{top-bar:words.measure}} at the top and press {{terrain-tools:slope.label}}, or switch it on in {{side-panel:layers}}. The classes are 6 to 13°, 13 to 24° and over 24°. The status bar reads the slope under the pointer.

{{terrain-tools:strength.slopes}} makes the colours fainter. {{terrain-tools:exact.label}} shows the squares that were calculated instead of smooth edges.

Steps and banks narrower than about two cells of the heights look gentler than they are.

## Keep a result {#keep}

1. In the card, press {{terrain-tools:kept.keep}}.
2. Find it again in {{side-panel:drawings}}, among what you drew. It can go into [a group](#drawings/groups) too.
3. Press it, there or on the map, to open its card again.

A kept result is saved with the project. You can name it, name its ends, hide it and delete it from its menu. Something that you did not keep goes when you close its card.

Only a sight line, a profile made with {{tool:profile}} and the viewshed of one place can be kept. What several places see, and what is seen along or from a line, stays in the project only while its card is open. The profile of a drawn line you open again from the line.

## Move a place by keys {#by-keys}

1. Press {{key:finish}} with a tool chosen to put a place in the middle of the map.
2. Press Tab until a ring stands round a place.
3. Move it by one cell with {{press:arrows}}, by ten with {{press:shiftArrows}}.

## Do buildings and trees hide? {#objects}

If the pack knows buildings or trees, they hide what lies behind them, and the cards have the switch {{terrain-tools:block.label}}. Switched off, only the bare ground hides. On the card of a profile the same switch is called {{terrain-tools:block.labelHeights}}: there it also takes them out of the graph.

- Were they **measured** from above, the answer is **hidden**, as behind a hill.
- Are their heights **estimated**, the answer is {{terrain-tools:view.probablyHidden}}. The card says what is in the way, about how high it is, and what would be seen over the bare ground.
- With estimates the calculation runs twice, so it takes about twice as long.

> With estimates, {{terrain-tools:view.seen}} is the weak answer in a town: only a third to a half of what is shown so really is seen. {{terrain-tools:view.probablyHidden}} was right for at least 97 of 100 places in the open.

If an eye or a target is inside a building or a wood, it stands on the ground there, and the card says so. How the blocks look: [the map in 3D](#relief/objects).

## How far to trust it {#trust}

An answer is a calculation from the heights in the pack. It is not a promise about the ground.

- A new building, a felled wood, a parked vehicle, haze and darkness are not in it.
- A wall or a ditch narrower than one cell may be missing.
- The heights of a pack are as good as the files that it was made from. This is by far the largest error. Free heights with 30 m cells are typically 2 to 3 m off, include trees and roofs, and cut off sharp summits.
- A sight line is right for the heights in the pack; of the cells of a viewshed, about 3 in 1,000 are not. Neither says what stands on the ground today.
- A line in each card says which heights were used and how large their error is.
- If the heights show bare ground only, less is seen in towns and woods than the map shows.

::: How it is calculated
- The ground is a smooth surface through the middle of each cell. A place moves to the middle of its cell, by at most 0.71 of a cell.
- The curve of the earth and the bending of light are reckoned with: 7 cm at 1 km, 27 cm at 2 km, 6.7 m at 10 km.
- A result is uncertain when its smallest gap is within half of the vertical error that the worst source on the way states. If a source states no error, nothing is called uncertain, and the card says so.
- A viewshed uses the finest heights up to 2,048 cells from the eye. Farther away it doubles the cells, and hides a little too much rather than too little.
- Slope is worked out from the eight neighbours of each cell.
:::
