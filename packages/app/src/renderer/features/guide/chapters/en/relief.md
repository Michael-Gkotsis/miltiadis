# The map in 3D

The 3D map raises the hills by the heights in the pack. The tools, drawings and results stay the same, so you can go back and forth at any time.

## Raise the hills {#raise}

1. Press {{key:relief}}, or {{map-canvas:controls.relief}} at the right of the map.
2. Turn the map: {{press:rightDrag}} sideways. Up or down tilts it.
3. Press the same key or button again to lay the map flat.

{{start:relief}}

If the button is off, no pack is open, or the pack has no heights. [Make one with heights](#heights).

A new project starts flat. One that you left in 3D opens in 3D again.

## Move round a hill {#round}

| To do this | How |
|---|---|
| Look over a crest | Tilt with {{press:shiftUpDown}}, down to 80° in 3D. {{map-canvas:controls.tilt}} goes in steps, to 75° |
| See the other side | Turn with {{press:shiftSideways}}, or drag the compass sideways |
| Come back | {{key:wholeMap}} shows the whole map, {{map-canvas:controls.resetNorth}} puts north up |
| Keep this view | [Keep a view](#move/views). It remembers that it was in 3D |

## See why a sight line is blocked {#sight}

1. Draw a line with {{tool:sight}}, on the flat map or in 3D. [How](#terrain/sight).
2. Raise the hills, and turn the map until you see the line from the side.

The line now hangs in the air, from the eye to the target.

| What you see | Meaning |
|---|---|
| Green line | Seen up to here |
| Red dashed line | Behind the first thing in the way |
| Faint line | A hill stands between you and this part of the line |
| Upright line at the far end | How high something has to stand there to be seen |

The place where the line meets the ground says its height, and how far it is from the eye.

## Draw and measure on the hills {#draw}

Every tool works as on the flat map. Lines and areas lie on the ground, and all figures are the same as on the flat map.

> To choose a place on the far side of a crest, look from higher up. At a low angle the pointer can take the near side of the crest instead.

## Make low hills easier to see {#times}

Open {{top-bar:words.view}} at the top and press {{map-canvas:controls.times}} to show the ground 2 or 3 times as high, and again for its real height.

This is for the eye only. No calculation changes, and the scale bar says it for as long as it is on. The choice is remembered for the next time.

## Buildings and trees {#objects}

What the 3D map shows depends on what the pack knows:

| The pack has | You see |
|---|---|
| [Heights measured over roofs and trees](#heights/which) | Buildings with upright walls and the photo on the roof, and trees as they were measured |
| Outlines of buildings, or a map of tree heights | Plain grey blocks for buildings, and woods as one green surface as high as their trees. Their heights are [mostly estimates](#pack-files/objects) |
| Neither | Buildings drawn flat on the ground |

The blocks appear when you are near: zoom in if you see none. With no tool in hand, press a block or a wood: a line under the map says how high it is and how its height was found.

A measured building stands upright only if the base map has its outline, the heights are finer than about 8 m, and you look from near. Any other stays a smooth bump in the ground.

{{toggle-layers:objects.label}} in {{side-panel:layers}} shows the bare ground instead. That changes only the picture; whether buildings and trees hide what lies behind them is [another switch](#terrain/objects).

## What 3D needs {#needs}

- A pack with heights. Every way of [making a pack](#pack) gives them, and [better heights](#heights/better) shape the hills too. Contours and shading stay those of the pack.
- A graphics card that is not too old. If the map moves slowly, switch {{toggle-layers:objects.label}} off, or lay the map flat: the results are the same.

::: Why the hills can look soft or cut
- Heights with 30 m cells show no banks, walls or small gullies. The picture is as good as the heights.
- Outside the packs on the map there are no heights, so their outer edge looks cut.
- Woods are known in pieces of about 32 m, each with the mean height of its trees, and are drawn as one smooth surface. Single trees are left out of the picture, and still count in the calculations.
- Walls are plain grey, for an aerial picture is taken from above. The sides of trees, and of buildings without an outline, look smeared for the same reason. Roads and drawings run over the trees that cover them.
- The height under the pointer was tried on high mountains with 30 m heights. Tilted up to 55°, half of the places read within 0.5 m and 90 of 100 within 4 m. At 70° and from far off, it was 6 m and 16 m. For an exact place, look from higher up or lay the map flat.
:::
