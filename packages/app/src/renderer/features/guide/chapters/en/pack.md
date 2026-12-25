# What a pack is, and what it needs

A map pack is one folder with everything about one area: heights, contours, roads, water, buildings, names and, if you have one, a picture of the ground. You make it once from files that you already have. After that it needs no other file and no internet.

## What each thing needs {#needs}

Only heights are needed. Everything else is better with more.

| To have this | Give this |
|---|---|
| Hills, contours, slopes, {{tool:sight}}, {{tool:profile}}, {{tool:view}} | A file with **heights** |
| Roads and tracks, ways that follow roads | A file with **roads** |
| Rivers, lakes, buildings, woods | A file with those **shapes** |
| Names, and finding a place by its name | A file with **names** as points |
| {{toggle-layers:imagery.label}} | A **picture** that knows its place, such as an aerial photograph |
| Sight lines that count roofs and trees | Heights measured **over** them. See [which heights to take](#heights/which) |

[Files and formats](#pack-files) lists every kind of file that can be read.

## Make a pack {#make}

1. Put your files in one folder, or in one zip.
2. Drop them on the map, all together. Or press {{open-pack:switcher.openLabel}}, then {{open-pack:newPack}}.
3. In the list, check that each file says {{new-pack:files.used}}. If one does not, see [if a file is refused](#refused).
4. Press {{new-pack:files.next}}.
5. Set the [area and the details](#pack/area), then press {{new-pack:area.build}}.
6. When it is ready, press {{new-pack:built.open}}.

{{start:new-pack}}

You can close the window while it builds and go on working. A line in {{side-panel:pack}} says that it is building, and its button opens the window again.

## Set the area and the details {#area}

**The area.** Pull the blue corners. Dashed lines show how far each file reaches, and the finest heights are shaded. {{new-pack:area.everything}} takes all your files. The other button takes only the ground with the finest heights.

{{new-pack:area.datum}}: you are asked only when a file does not say it. A wrong choice shifts every height: [how to find out](#heights/measured-from).

{{new-pack:area.error}}: how far a height may be off. The application fills in what is usual for the size of the cells. Type a better number if the publisher gives one: it decides when an answer is called uncertain.

{{new-pack:area.sources}}: who made each file and under which licence. This is written into the pack and shown with the map.

{{new-pack:area.folder}} The pack goes into the library of the application. Choose another place if that disk is small.

## How large it can be {#size}

A pack can be up to 100 km long. Ask for about 94 km, because the edge is turned to the grid and rounded outward.

The window says the size of the pack, the free space and the time before you build. Finer heights cost much more than a larger area: cells half as large make four times as many.

| Longest side of the pack | Finest cells for calculations |
|---|---|
| Up to 14 km | 25 cm |
| Up to 28 km | 50 cm |
| Up to 56 km | 1 m |
| Up to 100 km | 2 m |

Finer files are accepted and are brought to these cells. Heights that you [add later](#heights/better) keep cells of 1 m, or of 2 m in a pack over 56 km. So for 25 or 50 cm, make a small pack that has the fine heights from the start.

## Give a pack to someone else {#share}

1. Find the folder of the pack. Its name ends in `.tpack`.
2. Make a zip of the whole folder.
3. The other person drops the zip on the window, or uses {{open-pack:actions.openZip}}.

Better heights that you added to the pack do not travel with the zip. Send their file too, and [add them](#heights/better) on the other computer, or sight lines will differ.

Check first that the licences of your files allow it. They stand in the pack, in the folder `licences`.

> A pack says where someone works. Think about who gets it.

::: What is in the folder
| File | What it holds |
|---|---|
| `manifest.json` | Name, area, sources, and a checksum of every file |
| `basemap.pmtiles` | Roads, water, buildings, land cover, names |
| `contours.pmtiles` | Contours: every 5 m for cells up to 6 m, every 10 m up to 15 m, else every 20 m |
| `elevation.pmtiles` | Heights for the look of the hills |
| `imagery.pmtiles` | The picture of the ground, if there is one |
| `grid/elevation.tgs` | Heights for calculations |
| `datacard.md` | A summary to read |
| `licences` | The licences of the sources |

Do not change a file inside a pack: its checksum would no longer fit, and the pack can be refused. Make the pack again.
:::
