# Heights

Every answer of the terrain tools rests on the heights. Ten minutes spent here are worth more than any other choice.

## Which heights to take {#which}

{{figure:heights-kinds}}

| Kind | What it is | Good for |
|---|---|---|
| **Surface model**, DSM | The top of everything: roofs, tree tops, ground | Sight lines and what can be seen |
| **Ground model**, DTM | The bare ground, with buildings and trees taken off | Slopes, contours, ways on foot |

A pack made from your files holds one of the two. Do not give both for the same ground: both are read as the ground, and one of them simply covers the other.

- To know what an observer sees, take the surface model.
- To plan ways and read slopes, take the ground model.
- To have both, make two packs with two names.

## How fine they should be {#cells}

The size of a cell is how far apart the heights stand.

| Cells | Usual source | What it shows |
|---|---|---|
| 30 m | Satellite, free for the whole earth | Hills and valleys. No house, no bank |
| 5 to 10 m | National survey | Folds of the ground, large cuttings |
| 1 to 2 m | Lidar from an aircraft | Banks, ditches, houses in a surface model |
| 10 to 50 cm | [Drone survey](#drone) | Walls, single trees |

Mix them: coarse heights for the whole area and fine ones for the part that matters. The finest counts wherever it reaches.

## What the heights are measured from {#measured-from}

"Sea level" is not the same everywhere, and a GPS unit measures from something else again. If your file does not say it, the window asks. A wrong choice moves every height by the same amount, up to tens of metres.

| Choose | When |
|---|---|
| {{new-pack:datums.piraeus}} | Greek national maps and surveys |
| {{new-pack:datums.egm2008}} | Copernicus heights and most new worldwide data |
| {{new-pack:datums.egm96}} | SRTM and older worldwide data |
| {{new-pack:datums.evrf}} | European data that names EVRF or EVRS |
| {{new-pack:datums.ellipsoid}} | Raw GPS or GNSS heights, and many drone surveys |
| {{new-pack:datums.msl}} | It says "above sea level" and no more |

**To find out:** look at the page or the paper that came with the file. If there is none, compare one height with a point that you know, such as a summit on a map sheet. In Greece, raw GPS heights read tens of metres higher than the map.

> Between two places in one file the difference stays right, so sight lines inside one file still hold. The trouble begins where two files meet.

## The error of the heights {#error}

The error decides when an answer is called uncertain: a gap under half of it. Use the publisher's number for the vertical error. If there is none, keep what is filled in:

| Cells | Filled in |
|---|---|
| Up to 2 m | 0.5 m |
| Up to 10 m | 2 m |
| Larger | 4 m |

Copernicus and SRTM files are recognised and get their published error.

A number that is too small makes the application sound surer than it is.

## Add better heights to a part of a pack {#better}

Do this when you get finer heights for a small area, such as a lidar tile or a drone survey, and want to keep the pack.

1. Open the pack.
2. At the foot of {{layers-panel:title}}, press {{add-heights:list.add}}.
3. Drop the file with the heights and press {{add-heights:next}}.
4. Check what was found, give it a name, and press {{add-heights:details.add}}.
5. Read how the new heights meet the old ones along the edge, and press {{add-heights:added.done}}.

{{start:better-heights}}

A dashed line on the map shows where they lie. Sight lines, slopes, profiles and viewsheds use them from now on. The picture of the hills and the contours stay those of the pack.

The pack itself is not changed. Remove the added heights in {{layers-panel:title}} at any time.

> If the difference along the edge is large and always to the same side, the two are measured from different heights. Remove them, and add them again with [the right choice](#heights/measured-from).

::: Technical details
- Added heights keep cells down to 1 m, or 2 m in a pack over 56 km, also when the heights of the pack are coarser. Finer ones are averaged, unless the pack itself was made with finer heights.
- A pack takes up to 64 added pieces.
- Heights from the ellipsoid are turned into heights above the sea with EGM96, which adds about 1 m to the error.
- A pack that itself counts from the ellipsoid cannot take heights that count from the sea.
:::
