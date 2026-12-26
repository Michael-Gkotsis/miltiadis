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
| Sight lines that count roofs and trees, and houses that stand up in 3D | Best: heights measured **over** them, beside those of the ground. See [which heights to take](#heights/which). One file of laser points gives both. Else outlines of buildings or a file of tree heights, from which the application [estimates them](#pack-files/objects) |

[Files and formats](#pack-files) lists every kind of file that can be read.

## Make a pack {#make}

1. Put your files in one folder, or in one zip.
2. Drop them on the map, all together. Or press {{open-pack:switcher.openLabel}}, then {{open-pack:newPack}}.
3. Look through the list. Under {{new-pack:files.asking}}, [answer what the window asks](#pack/answers). Check that each file with heights is rightly called ground or surface. If a file stands under {{new-pack:files.unusable}}, see [if a file is refused](#refused).
4. Press {{new-pack:files.next}}.
5. Set the [area and the details](#pack/area), and [exact or smaller](#pack/quality). Then press {{new-pack:area.build}}.
6. When it is ready, read [how close it came](#pack/result), and press {{new-pack:built.open}}.

{{start:new-pack}}

You can close the window while it builds and go on working. A line in {{side-panel:pack}} says that it is building, and its button opens the window again.

## Start from what you have {#start}

| You have | Do this |
|---|---|
| Photographs from a drone | They cannot go in as they are. [A second program](#drone) makes heights and a picture of them first |
| Files that a drone program made | Drop `dtm.tif`, `dsm.tif` and the aerial picture together. [Which is which](#drone/files) |
| One file of [laser or drone points](#pack-files/points), such as `.laz` or `.ply` | Drop it. It gives the ground and [what stands on it](#pack-files/points) |
| A CAD drawing with contour lines or spot heights | Save it as `.dxf` and drop it. [Each layer becomes something](#pack-files/cad) |
| A CAD drawing without heights | The same, together with a file of heights for the area |
| A map as PDF, scan or CorelDRAW drawing | It is a picture and makes no pack. Lay it [over the map of a pack](#sheets) |
| Nothing yet | Get heights from [one of these sources](#heights/cells) and an OpenStreetMap extract of the region |

## Answer what the window asks {#answers}

The application finds out most things by itself. It asks when a file does not say something, and you can correct what it found.

| The window asks | Answer |
|---|---|
| {{new-pack:systems.choose}} | The system that the numbers in the file belong to. Common ones are in the list. For any other, choose {{new-pack:systems.other}} and type its EPSG number |
| {{new-pack:shapes.choose}} | What the shapes are: roads, tracks, rivers, lakes, buildings, woods, places, summits or heights |
| {{new-pack:role.ground}}, {{new-pack:role.surface}} or {{new-pack:role.canopy}} | For each grid of heights: the bare ground, the top of what stands on it, or only how high the trees are. It is filled in already, as ground if the name does not say otherwise |

The system comes with the file, on the page or from the person who gave it to you. If you choose one that cannot be right for the numbers, the window goes on asking. But a wrong one that could be right is taken, and puts the file somewhere else, sometimes only 200 m away. Compare a road or a summit when the pack is open.

A file whose name holds `dsm` or `surface` as a word of its own, such as `site_dsm.tif`, is taken for the surface by itself, when heights of the ground, about as fine, lie under it. Check it in the list.

## Set the area and the details {#area}

**The area.** Pull the blue corners. Dashed lines show how far each file reaches, and the finest heights are shaded. {{new-pack:area.everything}} takes all ground that has heights; roads and pictures beyond it are cut. If some of your heights are finer than others, a second button takes only the finest.

{{new-pack:area.datum}}: you are asked only when a file does not say it. A wrong choice shifts every height: [how to find out](#heights/measured-from).

{{new-pack:area.error}}: how far a height may be off. The application fills in the number of a known publisher, or what it found by comparing inside laser points and contour lines, or else what is usual for the size of the cells. Type a better number if the publisher gives one: it decides when an answer is called uncertain.

{{new-pack:objects.title}} is there when your files hold buildings or tree heights that have to be [estimated](#pack-files/objects). For files that are not very large it says how many buildings have a height. For buildings you can type {{new-pack:objects.typical}} and {{new-pack:objects.floor}} as they are usual in the area.

{{new-pack:area.sources}}: who made each file and under which licence. This is written into the pack and shown with the map.

{{new-pack:area.folder}} The pack goes into the library of the application. Choose another place if that disk is small.

## Exact or smaller {#quality}

| | {{new-pack:quality.exact}} | {{new-pack:quality.smaller}} |
|---|---|---|
| Pictures | Every pixel as in your file | Compressed |
| Heights | On finer cells than your file has, so that hardly anything is lost | On cells about as large as in your file, less exact |
| Good for | Drone surveys, close looks, the pack that you keep | Large areas, a small disk, passing it on |

The window says the size of both before you build. Take {{new-pack:quality.exact}} if you have the room.

{{new-pack:quality.keep}} puts a copy of your files into the pack. Then you can make a smaller pack from it later without looking for the files. It makes the pack larger by the size of the files. In a [large area](#pack/large), every pack that a file reaches into gets a copy of that file.

To make the smaller one, open the exact pack and press {{new-pack:built.smaller}} in {{side-panel:pack}}. The button is there only if the exact pack kept your files. The other way round there is no button: make the exact pack again from your files.

::: How much is lost
- In mountains, 30 m heights came within 3 cm of the file in an exact pack, and within 1 m in a smaller one, as a typical difference.
- An exact pack turns heights onto cells of about a fifth of their own size, but not under 1 m: 30 m onto 4 m, 10 m onto 2 m, 5 m onto 1 m. Heights of 1 m or finer keep about their size. Heights that already lie on the grid of the pack are not turned at all. If the pack is [too large for that](#pack/size), it takes the finest cells that it has room for.
- A picture with more than 8 bits for each colour is cut to 8, which is what a screen shows.
- An exact picture with pixels of 10 cm can take more than 400 MB for each square kilometre.
:::

## How large it can be {#size}

One pack can be up to 100 km long. A larger area is [built as several packs](#pack/large), which the map shows as one.

The window says the size of the pack, the free space and the time before you build. Finer heights cost much more than a larger area: cells half as large make four times as many.

| Longest side of the pack | Finest cells for calculations |
|---|---|
| Up to 6 km | 12.5 cm |
| Up to 13 km | 25 cm |
| Up to 27 km | 50 cm |
| Up to 55 km | 1 m |
| Up to 100 km | 2 m |

Finer files are accepted and are brought to these cells. Heights that you [add later](#heights/better) keep cells of 1 m, or of 2 m in a pack over 56 km. So for finer cells, make a small pack that has the fine heights from the start.

## A large area {#large}

An area close to 100 km long, or longer, is cut into several packs. You do nothing for that: the picture shows the cuts as blue lines, with a number for each pack.

- {{new-pack:area.packs.label}}: how many packs it becomes. More packs keep all cells of your files. Fewer packs have coarser heights.
- A part without heights is left out.
- Where the area crosses from one grid zone into the next, the packs reach a little over the border. Nothing is missing there.

The packs are built one after another, and a coarse map of the whole area at the end. When all are ready, press {{new-pack:builtArea.open}}. The window says how many packs are ready, and not how close they came to your files. Leave your files where they are until then.

**To stop and go on later:**

1. Press {{new-pack:build.stop}}. To go on at once, press the build button again.
2. On another day, open this window. If it still shows your answers, press {{new-pack:area.back}} and {{new-pack:files.cancel}}, and open it again.
3. Press {{new-pack:begun.goOn}} beside the area, then the build button.

Finished packs are not built again. If you change an answer, a new area begins. {{new-pack:begun.forget}} gives an area up; its finished packs stay in your library.

If one pack fails, the others are built all the same, unless the disk is full. {{new-pack:builtArea.retry}} tries again.

A calculation works in one pack at a time. To look or measure across a cut, [join the packs](#several-packs/join) around that place. How the map shows them together: [several packs on one map](#several-packs).

## Read how close it came {#result}

When the pack is ready, the window compares it with your files.

| Line | What it says |
|---|---|
| {{new-pack:built.pictures}} | {{new-pack:built.everyPixel}}, or {{new-pack:built.compressed}} |
| {{new-pack:built.heights}} | {{new-pack:built.same}}, or how far off they usually are and at most |
| {{new-pack:built.surface}} | The same for roofs and trees. They are kept in steps of 25 cm, up to 63.5 m above the ground |
| {{new-pack:built.originals}} | Whether your files are in the pack |

The largest difference is nearly always at a sheer edge, such as a wall or a quarry: there two cells side by side are metres apart.

## Give a pack to someone else {#share}

1. Find the folder of the pack. Its name ends in `.tpack`. If you did not choose another place, it is in the folder `packs` of the data folder. The version number in the application opens a window that says where the data folder is.
2. Make a zip of the whole folder, one zip for each pack.
3. The other person drops the zip on the window, or uses {{open-pack:actions.openZip}}.

If you [kept your files in the pack](#pack/quality), they travel with it. To send less, make a smaller copy first. It is made from those files, so it has no better heights and no map sheets.

Better heights that you added to the pack, and its [map sheets](#sheets/kept), are not unpacked from a zip. Send their files too, and [add the heights](#heights/better) on the other computer, or sight lines will differ. Or give the folder itself on a drive, without a zip: then both mostly come along, and {{open-pack:actions.openFolder}} opens it.

Check first that the licences of your files allow it. They stand in the pack, in the folder `licences`.

> A pack says where someone works. Think about who gets it.

## Find or delete a pack {#library}

1. In {{side-panel:pack}}, press {{open-pack:switcher.openLabel}}
2. Find the pack in the list. With many packs, type a part of its name.
3. Press {{open-pack:actions.open}}, or {{open-pack:actions.delete}}

A deleted pack goes to the recycle bin of the computer. {{open-pack:switcher.sources}} in the panel says of which large area the open pack is a part, and from which packs it was joined.

::: What is in the folder
| File | What it holds |
|---|---|
| `manifest.json` | Name, area, sources, and a checksum of every file |
| `basemap.pmtiles` | Roads, water, buildings, land cover, names |
| `contours.pmtiles` | Contours: every 1 m where all heights are finer than 1 m, every 5 m for other cells up to 6 m, every 10 m up to 15 m, else every 20 m |
| `elevation.pmtiles` | Heights for the look of the hills |
| `surface.pmtiles` | Heights with roofs and trees, for the 3D map, if you gave them |
| `objects.pmtiles` | Buildings and woods of estimated height as blocks, for the 3D map |
| `imagery.pmtiles` | The picture of the ground, if there is one |
| `grid/elevation.tgs` | Heights for calculations |
| `originals` | Your own files, if you kept them |
| `datacard.md` | A summary to read |
| `licences` | The licences of the sources |

Do not change a file inside a pack: its checksum would no longer fit, and the pack can be refused. Make the pack again.
:::
