# M1 demo: an offline map that you can measure on

For the owner. About 30 minutes, on Windows with the installed or the portable application.
M1 shows a map from a terrain pack, with no network: references, distances, bearings, areas, range rings
and three coordinate systems. There is no planning with forces yet.

No source code and no command line are needed. The three steps that need them (building the pack twice,
and timing on the laptop) are in the [appendix](#appendix-for-a-developer).

## Before you start

Ask the agent in the project for two things:

1. **The application**: `Miltiadis-Setup-0.0.0-x64.zip`, which holds the installer, or
   `Miltiadis-0.0.0-win-x64-portable.zip` to unzip anywhere and start with `Miltiadis.exe`.
2. **The sample terrain pack**: `sample-public-01.tpack.zip` (about 2 MB). It is about 11 by 11 km of
   eastern Evia, across the meridian 24° E, from public data.

The build is not signed. Windows may warn you: choose **More info**, then **Run anyway**.

The Windows build is made on Linux and no check starts it, so your try-out is its first start on
Windows. The agent checked the values of this script on a Linux test build, by mouse and by emulated touch,
with graphics drawn in software. Nothing here was tried on Windows, on a touch screen or on a real
graphics card.

## How exact a hand is

The values below are computed independently of the application (PROJ and GeographicLib). A pointer is
not that exact. With the scale bar at 500 m (the status bar reads about `Scale 1:24100`):

| You do | Expect |
|---|---|
| Read the reference with the mouse on the middle of a summit's name | each group of five digits within about 30 (30 m) of the value |
| Type a reference into **Go to a position** | the exact place |
| Measure between the two summits with the mouse | distance within about 50 m, bearing within 1° (about 15 mils) |
| The same with a finger | about twice those figures |

Zoom in one step (**+**) before you place a point to halve the error.

## The two places

Both are summits. Their names are on the map in Greek, with the height. The summit is at the **middle** of
its name. **A** is west of 24° E (MGRS zone 34), **B** is east of it (zone 35).

| | A: Φονικό 733 | B: Σαρακηνόκαστρο 508 |
|---|---|---|
| Where on the first view | upper left of the middle | right of the middle |
| Latitude, longitude (WGS 84) | 38.54450 N, 23.97759 E | 38.53493 N, 24.02588 E |
| WGS 84 MGRS | `34S GH 59505 70435` | `35S KC 40761 69363` |
| ED50 MGRS | `34S GH 59568 70617` | `35S KC 40807 69542` |
| Greek Grid TM87 | `E 497897 N 4265944` | `E 502106 N 4264882` |

## Step 1: install, then go offline

Get both files first. Then **turn the network off**: unplug the cable and switch Wi-Fi off. Leave it off.

1. Run the setup file, or unzip the portable zip and start `Miltiadis.exe`. The setup file, the desktop
   and the taskbar show the folded map as the icon.
2. Unzip `sample-public-01.tpack.zip` into a new folder, for example `Documents\Miltiadis packs`
   (right click, **Extract All**, and choose that folder).

## Step 2: open the pack

1. At the first start the dialog **Open terrain pack** opens by itself. If it does not, press **Open…**
   at the foot of the **Layers** panel.
2. Press **Add library folder…** and choose the folder you unzipped into.
3. The dialog says how many packs there are, and **Search packs** finds one by a part of its name.
   A card appears, **Sample: eastern Evia at 24° E**. It must say: Extent `11.1 × 11.1 km`, Grid zone
   `UTM 34`, Finest cell `24.0 m`, Vertical datum `EGM2008`, a licence line (Copernicus and
   OpenStreetMap), Size `1.7 MB`.
4. Press **Open**. The map of the valley appears, with hills, contours, roads, village names and grid
   lines labelled `34S GH` and `35S KC`. The panel names the pack, its sources and `EGM2008`. The status
   bar says `Offline · no network`.

The application must not say that the map cannot start or runs without graphics acceleration. If it
does, note the message.

`Ctrl+Alt+P` shows the performance overlay. Its last row, **Pack open to full frame**, is the time from
your press to the whole map; the target on the reference laptop is under 2,000 ms. Press the keys again
to hide it.

## Step 3: layers, zoom, turn and tilt

1. In the **Layers** panel switch each one off and on again: Hillshade, Contours, Land cover, Roads and
   tracks, Water, Buildings, Place names, MGRS grid. Only that part of the map may change.
   Buildings show when you zoom in close, and most houses are missing: the pack holds only those of
   OpenStreetMap.
2. **Mouse.** Drag to move, or hold the wheel down and drag, which also works while you draw.
   Turn the wheel to zoom. Drag with the right button (or `Ctrl` and drag):
   sideways turns the map, up and down tilts it.
3. **Touch.** Drag with one finger. Pinch to zoom. Twist two fingers to turn. Move two fingers up and
   down together to tilt.
4. **Buttons**, top right: **+**, **−**, **Whole map** (`F`), which brings all of the open map back from
   wherever you are, **Reset north**, and **Tilt**, which steps through 0°, 45° and 60°,
   and **Shortcuts** (`F1` or `?`), which lists every shortcut. `Esc` closes the list.
5. Finish with **Reset north** and tilt 0°.

## Step 4: read references

1. Press **Select** (the arrow, or `V`). Put the mouse on the middle of **Φονικό 733**. The status bar,
   bottom left, reads about `34S GH 59505 70435`, `WGS 84`. With touch, tap the name.
2. Move east, towards **Σαρακηνόκαστρο**. About half way, at 24° E, the reference changes from
   `34S GH 6…` to `35S KC 3…`. The grid lines on the two sides lean different ways: each zone has its own
   grid. With touch, tap on one side and then on the other.
3. Press the reference in the status bar (**Go to a position**). Type `35S KC 40761 69363` and press
   **Go**. The middle of the map is then on **B**. Type `34S GH 59505 70435` to go to **A**.
   Latitude and longitude work too, such as `38.54450 23.97759`.

## Step 5: measure

1. With **Go to a position**, go to `35S KC 38671 69961`, halfway between A and B. Zoom until the scale
   bar says 500 m: both summits are on the screen.
2. Press **Distance** (`D`). Press on A, drag to B without waiting and let go. The card at the bottom left of
   the map must read about
   **`4342 m · 102° grid`** and `1819 mils · 4344 m on the grid`.
3. Press **Close** on the card. Tap (or click) A, then tap B: the same numbers. Every further tap adds a
   leg. Take it back with `Backspace` or `Ctrl+Z`, and finish with `Enter`, a double click or **Done**.
4. In the status bar press **Bearings: grid** and choose in turn:

| Choose | The card reads |
|---|---|
| Grid north | `102° grid`, `1819 mils` |
| True north | `104° true`, `1852 mils` |
| Magnetic north | `099° magnetic`, `1758 mils` |

The difference between true and magnetic is the declination here, about 5.3° east (the model WMM2025).
`4342 m` is the distance on the ground; `4344 m` is the same line on the map grid.

The keys for drawing, which also stand on the buttons and in the menu of a right click (touch: hold a
finger on the map):

| Key | What it does |
|---|---|
| `D`, `N`, `A`, `C`, `T`, `V` | distance, bearing, area, range rings, text, select |
| `Enter`, or a double click | finish |
| `Backspace` or `Ctrl+Z` | take the last point back |
| `Esc` | cancel the drawing; again: close the card; again: put the tool away |
| `E` | start a leg at the point of a distance nearest to the pointer, or at the chosen point |
| `Delete` | remove the chosen leg or drawing |
| `U` | make the line curved, or straight again |
| `H` | make the line follow the roads of the map, or leave them |
| `K` | bend: pull a leg of a distance to the side |
| `Ctrl` held | the next point goes to a fixed angle, 15° apart from grid north |
| `Alt` held | the next point does not join another |
| wheel held down and dragged | move the map without leaving the drawing |

Every drawing stays in the list in the **Layers** panel; **Remove** takes it away. Point at one in the
list: it is lit up on the map in blue. Press it (or, with **Select**, press the drawing on the map): the
list then opens its label, its colour and, for a distance of several legs, each leg. With **Select**, drag
one of its points to move it. A point let go close to another joins it: a blue ring shows which one before
you let go. An area is closed by a press on its first corner.

5. **Along roads.** Zoom in on a village until the scale bar says 50 m. Press `D`, then `H`, and click
   roughly along a winding road, a point every 50 to 100 m. The line lies on the road, bends included, and
   the card says `along the map's roads`. Press `H` again: your own points are back. The map's road can lie
   some metres from the real one, so the length is that of the map's road.
6. **Curved and bent.** Choose the line in the list. Under **Shape** choose **Curved**, then **Straight**.
   Press **Bend a leg** (`K`) and pull one leg to the side; `Esc` ends it. **Straighten bent legs** takes
   the bends out.
7. **Fixed angles.** Press `D`, click once, hold `Ctrl` and move: the line turns in steps of 15°. On a touch
   screen press **Fixed angles** on the card. **No joining** beside it, or `Alt`, keeps a point apart from
   its neighbours. Both last for one drawing.
8. **The look of a label.** Choose a drawing in the list and type a label. Under **Label on the map** change
   its size, **Bold**, **Italic**, colour and outline. A text (`T`) can also be turned. Greek letters have the
   same choices.

## Step 6: area, range rings, copy

1. Press **Area** (`A`). Tap A, then B, then the middle of the village name **Manikia**, then **Done** on
   the card. About **`1.45 km²`**, perimeter `8952 m` (within about 0.1 km² and 100 m).
2. Press **Range rings** (`C`). A card shows `300, 600` with a slider for each ring, and the rings follow
   the pointer. Tap A. Two rings appear, labelled `300 m` and `600 m`, and the list opens them: move a
   slider, press **Add ring**, give a ring a label and a colour. With a mouse, turn the wheel over a
   ring: that ring grows or shrinks, and the map does not zoom. `Esc` lets go of them. Press **Text**
   (`T`), tap the map, type a word and press `Enter`.
3. Press **Select**. Right click on A (touch: hold a finger on it) and choose **Copy MGRS**. A notice reads
   `Copied 34S GH 59505 70435 (WGS 84)` (your figures within the tolerance above) and goes after a few
   seconds. Paste into Notepad to see the text. The same menu has **Measure from here**, **Range rings
   here** and **Centre here**.

## Step 7: ED50 and Greek Grid TM87

1. In the status bar press **WGS 84** and choose **ED50 MGRS**. The panel now says ED50 under **MGRS
   grid**, and the grid lines move by about 190 m.
2. Read A and B again (or type the ED50 values from the table into **Go to a position**):
   `34S GH 59568 70617` and `35S KC 40807 69542`. The measurement reads `4342 m · 102° ED50 grid`,
   `1819 mils · 4344 m on the ED50 grid`. The copy menu says **Copy MGRS (ED50)** and the copied text ends
   `(ED50)`.
3. Choose **Greek Grid TM87 (ΕΓΣΑ87)**. A reads `E 497897 N 4265944`, B `E 502106 N 4264882`, the lines
   are **Greek Grid lines**, and the measurement reads `4342 m · 104° TM87 grid`,
   `1852 mils · 4340 m on the TM87 grid`. The bearing differs by 2° because grid north of TM87 is not grid
   north of zone 34.
4. Go back to **WGS 84 MGRS**.

ED50 here is accurate to about 10 m and TM87 to about 1 m. If you have a printed sheet in ED50, compare
a point on it with the application: no one has done that yet, nor checked the two-letter square names of
ED50 against a printed Greek sheet.

## Step 8: close and open again

Close the application and start it again. The same pack opens by itself, with your layers and your choice
of coordinates.

## What to look at

No mockup showed these parts. Say what you would change.

| Part | Where to find it | What to judge |
|---|---|---|
| The card of a pack | the dialog **Open terrain pack** | the facts shown, and their order |
| Go to a position | press the reference in the status bar | the field, the note about datums, the messages for a wrong entry |
| Coordinate reference system | press **WGS 84** in the status bar | the three names and their one-line descriptions |
| Bearings | press **Bearings: …** | the choices |
| Range rings card | press **Range rings** | how the radii are set |
| Copy notice | right click or hold, **Copy MGRS** | where it stands, how long it stays, what it says |
| Grid values | the lines and the numbers along the edges of the map | size, weight, how much they cover |

Also: no line is drawn along 24° E itself, where the two grids meet.

## Questions for you

The questions of section 13.3 of the M1 plan. For 1 to 6 you were told the proposed answers on 23 December
2026 and the milestone was built so; say if any should change (sample area and sources, the last metre of
MGRS, a flat map with tilt, grid bearing with mils, the label font, no elevation or slope readout until
M2). Two are open, and either may wait:

- **Imagery.** Should the first real packs hold orthophotos or scanned sheets?
- **Removable drives.** Are packs on removable or shared drives a real case?

## Afterwards (optional)

Setup file: Settings, Apps, Miltiadis, Uninstall. Portable: delete the folder. Delete the folder of the
pack as you like.

## Appendix: for a developer

These are steps 1, 2 and 9 of the demo script in the M1 plan. They need the source code.

**Build the pack twice and compare.** Follow
[the data card of the sample pack](../../packs/sample-public-01.md) to fetch the inputs (about 1 GB) and to
install the pinned GDAL (Linux). Then:

```bash
GDAL="$(bash ci/gdal.sh bin)"
pnpm tools pack build --config packs/sample-public-01.json --out out/first.tpack --gdal-bin "$GDAL"
pnpm tools pack build --config packs/sample-public-01.json --out out/second.tpack --gdal-bin "$GDAL"
pnpm tools pack verify out/first.tpack
pnpm tools pack info out/first.tpack
pnpm tools pack info out/second.tpack
```

The two content hashes are equal, and begin `a32700d5`.

**Time it on the reference laptop.** Set it up as in the
[reference-machine runbook](../runbooks/reference-machine.md), then run `pnpm package:e2e` and
`pnpm bench m1 --pack <path to sample-public-01.tpack>`. Read the gate table: pan and zoom (p95 at most
16.7 ms, p99 at most 33.3 ms), the first full frame of a pack (at most 2,000 ms) and the delay while a
measurement is dragged (p95 at most 50 ms). The two ways of drawing 1,000 symbols are reported without a
limit: [R-1000 at M1](../performance/r1000-M1.md).
