# M2 demo: what can be seen from where

For the owner. About 35 minutes, on Windows with the installed application.
M2 calculates with the heights of a terrain pack: sight lines, height profiles, what can be seen from a
place, and slopes. It also makes packs from your own files, opens zipped packs, and saves everything that you draw or keep. Every result is a
calculation from the heights in the pack: [what it takes for granted](../assumptions/terrain.md).

No source code and no command line are needed. The steps that need them are in the
[appendix](#appendix-for-a-developer).

## Before you start

Ask the agent in the project for three things:

1. **The application**: `Miltiadis-Setup-0.0.0-x64.zip`, which holds the installer.
2. **The sample pack, made again for M2**: `sample-public-01.tpack.zip`. The one of M1 has no heights to
   calculate with.
3. **The demo files**: `M2-demo-files.zip`, with `made-up-hill.tif` and `heights-west-of-the-sample.tif`.
   Unzip this one.

Then **turn the network off** and leave it off. Windows may warn you about the installer, which is not
signed: choose **More info**, then **Run anyway**.

The agent checked the values below on a Linux test build by mouse. Nothing here was tried on Windows. A
place that you press by hand is off by up to about 30 m, so your figures differ a little. The values in
**bold** should be the same.

A and B are the summits of the M1 demo: **A** is Φονικό 733, left of the middle on the first view, and
**B** is Σαρακηνόκαστρο 508, to its right.

## Step 1: open a zipped pack

1. Press **Map data** in the bar at the top, then **Open a pack…**, and choose `sample-public-01.tpack.zip` as it is,
   without unzipping it. Or drop it on the window.
2. It is unpacked once and opens. Under **Measure** the terrain tools become active: **Line of
   sight** (`W`), **Elevation profile** (`P`) and **Viewshed** (`S`).

## Step 2: is B seen from A?

1. Press `W`, press on A, then on B. The card says **B is seen from A**, with a smallest gap of
   about 1.8 m. A gap **under 0.6 m counts as uncertain**, half of what the heights can be off by.
2. Set **Target height** to 0. The gap shrinks to about 0.9 m. Set it back to 1.
3. Press on B: it grows, and the card asks for its new place. Press somewhere behind a ridge. The line on
   the map is dashed from the first thing in the way, and the card says how high B would have to be,
   and the bearing and the angle from A to B.
4. Drag B about. The answer and the chart follow. Drag it back to its summit.

## Step 3: the heights between them

1. Press `P`. The same line is now a profile: about 4,340 m long, from about 160 m to 731 m high.
2. Move the mouse along the chart, or tap it: the line below reads the distance and the height there.
3. Drag along the chart with the mouse, or press **Choose a part**: the card says how long that part is, how
   much higher or lower it ends, and its mean slope. Move its two ends by dragging, or with the arrow keys.
4. The line is coloured and thicker where it is steeper, and the strip under it says what kind of ground lies
   there. **True scale** draws heights as large as lengths.
5. **Table** shows the same figures as rows, and **Save…** keeps the chart as a picture or every height as a
   table file. **×** clears the line.

## Step 4: what can be seen from A?

1. Press `S`, then press on A. A coarse picture comes at once and a sharp one replaces it. Green is seen,
   orange dots are uncertain and grey stripes are dead ground; the card says what each means.
2. Set **Range** to 2000. About 23 % is visible, 7 % uncertain and 70 % dead ground. The card says how long
   it took and with which heights.
3. Set **Target height** to 5, as for a vehicle with an antenna. More is seen (about 27 %), and the card
   says **Worked out earlier**: only the drawing changed.
4. Drag the place along the ridge and watch the picture follow. Switch **Show dead ground** off and on.
5. Right click somewhere (or hold a finger) and choose **Viewshed from here**.

## Step 5: slopes, and keys

1. In the **Layers** panel switch on **Slope**. The classes are 6 to 13°, 13 to 24° and over 24°. The status
   bar reads the slope under the pointer. Beside it stands the kind of ground there, how the land lies and the
   nearest named place, such as **Wood · hilly · 1.2 km NW of** a village. A pack made before 25 December 2026
   knows only what its map drew, and says **Kind of ground not known** elsewhere.
2. With a line or a viewshed on the map, press `Tab` until a ring stands round a place. The arrow keys move
   it by one cell, with `Shift` by ten.

3. Draw a way with **Distance** (`D`): a few points, then `Enter`. `U` makes it curved. Its label now says how
   far it goes up and down. Right click on the line (or hold a finger) and choose **Elevation profile of this
   line**. The steepest part is red in the chart and on the map, and a white dot follows your pointer.
4. Right click on one of its points and choose **Line of sight from here**: it starts exactly there.

Then six small things:

1. Press the reference at the bottom left, type a part of a place's name (Greek works without accents) and
   press `Enter`: the map goes there. A reference or degrees work as before.
2. Choose a drawn distance and press **By numbers** at the bottom. Type `60` and `1200` and press `Enter`: a leg
   of 1200 m at 60 degrees from the north in use is added.
3. In the list of drawings press the eye: the drawing is hidden, and shown again by a second press.
4. Remove it, then press **Bring back**.
5. Right click a place and choose **Copy latitude and longitude**.
6. Move **Strength** under **Slope**, and in the card of a viewshed.

## Step 6: better heights for a part of the map

`made-up-hill.tif` is invented. It holds the heights near A once more, with a hill added that does not
exist, in the Greek Grid and with cells of 5 m.

1. Draw the sight line from A to B again (`W`), with **Target height** back at 1.
2. Press **Add better heights…** in the **Pack** panel and drop the file there. The window names its
   coordinate system and its heights. Press **Next**.
3. It asks what the heights are measured from, because the file does not say: choose **EGM2008 geoid**.
   Press **Add heights**.
4. The window says how the new heights meet those of the pack along the edge. Press **Done**. The sight line
   is worked out again by itself and now says **B is hidden from A**, about 270 m from A.
5. Remove **made-up-hill** in the same panel. The old answer comes back. The pack itself was never changed.

## Step 7: a new pack from files

1. Drop `heights-west-of-the-sample.tif` on the map. **New pack from files** opens and names it. Press **Next**.
2. Pull a blue corner to change the area. Choose **EGM2008 geoid** again and press **Build pack**.
3. When it is ready (seconds for this small file), press **Open pack**. It has hills and contours and no roads,
   because the file holds heights alone. The tools of steps 2 to 5 work in it.
4. Do the same with files of your own, such as heights and roads of an area that you know. Whatever does not
   work is the most useful thing you can report.

## Step 8: nothing you draw is lost

1. Draw a line, press **Keep on map** on a sight line, and open **Views** at the left edge (`Ctrl+4`) and press
   **Keep this view…**. The bar at the top says **Saved** within a second of each.
2. Press **Undo** until the map is empty, then **Redo** until all is back.
3. End the application in the Task Manager and start it again. **Everything is there**, and the map stands where
   you left it.
4. Press the name of the project at the top left, then **Versions** and **Name a version now…**. Delete the line,
   choose the version and press **Go back to**: the line is back.
5. **Save to a file** in the same menu writes a `.miltiadis` file, which another computer with the application opens.

## Step 9: drawings for other programs

1. Press **Export**, then the entry for KML, GeoJSON or GPX. Open the file in a program that you use for maps.
2. Press the name of the project, then **Bring in drawings…**, and choose a KML, KMZ, GeoJSON or GPX file. The window
   lists what comes in, what lies **outside this map** and what cannot be drawn. A point becomes a marker with its
   name. One **Undo** takes all of it back.

## Step 10: the same project on another map pack

1. With the project of step 8 open, open another pack of the same area.
2. The message says which pack the project was made with and how many answers are different. **Show what
   changed** lists them, and **Use the first pack** goes back.

## Step 11: the map on paper

1. Press **Export**, then **Print or PDF…** (or Ctrl+P). Drag the map until the ground you want lies under the sheet.
2. Press **Save PDF…**, open the file and print it at **100 %** ("Actual size"). Lay a ruler on the line of 100 mm at
   the bottom: it must be 100 mm long. A kilometre of the grid is 40 mm at 1:25 000.
3. Choose **Several, to join** with 2 across and 1 down, and save again. The first page shows how the sheets lie;
   neighbours share 20 mm of paper.
4. Press **Print…** to send the same pages to your printer.

## Step 12: the lists at the left, and groups

1. Press the four tabs of the panel at the left in turn: **Drawings**, **Layers**, **Pack**, **Views**. Press **Lists**,
   the first button of the bar, and the panel is gone; the map has the whole window and the ground stays in its place. `Ctrl+B` does the same.
2. Pull the edge of the panel to make it wider, and pull it all the way to the edge of the window to close it.
3. In **Drawings** press **Choose several**, tick two drawings and a kept sight line, and press **Make a group**. Type a
   name. Drag another row into it.
4. Press the eye of the group, then of a row in it: the group is hidden, then shown again. Lock the group and try to
   move a drawing of it on the map: it stays.
5. In the menu of a row choose **Show only this**, then **Show the rest again** above the list. Type a name in **Find a
   drawing**.
6. Remove the group with its drawings and press **Undo** once: all of it is back, with its name.

## Questions for you

1. Are the three answers (seen, uncertain, hidden) clear, and is **uncertain** useful or in the way?
2. Is anything too slow on your computer? The card of the viewshed says the time.
3. On a small screen the card that opens folds the other one. Is one line enough of a folded card?

## Appendix: for a developer

- **The sample pack.** [Its data card](../../packs/sample-public-01.md) says how it is made. The content hash
  begins `ae54f156`.
- **The TypeScript kernels.** In the developer tools of a test build,
  `bridge.settings.set('terrain.kernelSet', 'ts')`, then reload. The figures are the same, the time is longer, and the
  card says **TypeScript kernels**. `'auto'` puts it back.
- **Speed on the reference machine.** `pnpm bench terrain` and `pnpm bench m2`
  ([runbook](../runbooks/reference-machine.md), [figures so far](../performance/terrain-M2.md)).
