# Print the map

A printed sheet is true to scale: you can measure on it with a ruler, and read positions from its grid.

## Print a sheet {#sheet}

1. Press {{key:print}}. Or press {{exchange:export.button}} in the bar at the top, then {{print-map:menu.item}}
2. Choose the paper, its direction and the scale.
3. Drag the map under the sheet until the right ground is on it. The arrow keys move it too.
4. The title is at first the name of the project, or of the pack if the project has none. Change it, if you want another.
5. Press {{print-map:window.savePdf}} for a file, or {{print-map:window.print}} for the printer.

{{start:print}}

Your choices are saved with the project. {{print-map:window.back}} closes the window.

## Choose the scale {#scale}

| Scale | 1 cm is | Ground on a wide A4 | On a wide A3 |
|---|---|---|---|
| 1:5 000 | 50 m | 1.35 × 0.73 km | 1.97 × 1.17 km |
| 1:10 000 | 100 m | 2.7 × 1.5 km | 3.9 × 2.3 km |
| 1:25 000 | 250 m | 6.8 × 3.7 km | 9.8 × 5.8 km |
| 1:50 000 | 500 m | 13.5 × 7.3 km | 19.7 × 11.7 km |
| 1:100 000 | 1 km | 27 × 14.6 km | 39 × 23 km |
| 1:250 000 | 2.5 km | 68 × 37 km | 98 × 58 km |

You do not have to work it out. {{print-map:window.fitDrawings}} takes the largest scale that holds everything you drew. {{print-map:window.fitView}} does the same for what the map showed when you opened the window.

## Print a larger area on several sheets {#several}

1. Under {{print-map:window.sheets}}, press {{print-map:window.several}}.
2. Choose how many across and down, up to 5 by 5. Or press {{print-map:window.fitDrawings}}: it takes as few sheets as your scale allows, and a smaller scale if 5 by 5 are not enough.
3. Drag the map. All sheets move as one.
4. Print. An overview comes first, then the sheets, each with its number and the numbers of its neighbours in the margin.
5. Lay each sheet over its neighbour by the strip of 2 cm that both show.

> The overview is smaller than the scale of the sheets. Do not measure on it.

## Check the print with a ruler {#check}

Printers often make a page a little smaller to fit it on the paper. Then every distance on it is wrong.

1. In the window of the printer, choose **Actual size** or **100 %**, never "Fit to page".
2. On the printed sheet, find the line at the foot that says it is 100 mm.
3. Measure it. If it is not 100 mm, print again.

## What stands on the sheet {#content}

| Part | What it says |
|---|---|
| The grid with its numbers | Positions in the [coordinate system](#move/system) that you chose. Grid north is up |
| The scale bar and the line of 100 mm | Distances, and whether the print is right |
| The figure of the norths | The angle from grid north to magnetic north at this place and date, in degrees and mils |
| Names of the systems | What positions and heights count from |
| Sources | Who made the map data. Their licences ask for it, so it always prints |
| The marking of the project | At the top, if [you set one](#projects/name) |

| Switch | What it does |
|---|---|
| {{print-map:window.drawings}} | Off, the sheet shows only the map, your map sheets, slopes and a viewshed |
| {{print-map:window.lighterHills}} | {{print-map:window.lighterHillsFor}} |
| {{print-map:window.signs}} | Shows what the signs of the map mean |

[Layers](#move/layers) print as you switched them on the map. So before you print, switch off what makes the sheet too full. If slopes or a viewshed are shown, the sheet explains their colours, as long as {{print-map:window.signs}} is on.

A map in 3D prints flat, and is in 3D again when you close the window. The sheet always has the usual colours, also in the {{top-bar:display.looks.night.name}} look.

## If something is wrong {#wrong}

| The window says | What to do |
|---|---|
| {{print-map:window.tooLarge}} | Do one of the two, or print two maps |
| {{print-map:refused.pageTooFull}} | Hide the track, or [make it lighter](#drawings/several) |
| {{print-map:refused.noPrinter}} | Take the PDF to a computer with a printer |
| The ground of some packs will be missing | Take a larger scale with more sheets, or [join packs](#several-packs/join) first. What is missing on the overview alone still prints on the sheets |
| It has fewer dots per inch | Nothing. The grid, the drawings and the scale stay exact |
| The system does not reach this place | Close the window, choose {{status-bar:systems.wgs84.name}} in the status bar, and open it again |

Sheets can be printed only north of the equator, whatever the system.

::: Technical details
- A sheet is a rectangle of the chosen grid: UTM or the Greek Grid. All sheets of one map use one zone, so that they join.
- The picture of the map has 300 dots per inch, if the graphics card can draw that many. The grid, the drawings and the words are shapes, sharp at any size.
- The angle to magnetic north comes from the World Magnetic Model of 2025.
:::
