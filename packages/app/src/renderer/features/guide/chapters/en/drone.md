# Make a pack from a drone survey

Miltiadis does not read the photographs themselves. Another program turns them into heights and one aerial picture, and Miltiadis makes the pack from those files.

{{figure:drone-survey}}

## What you need {#need}

| Thing | What for | Needed? |
|---|---|---|
| A drone with a camera that writes its position into each photograph | The survey | Yes |
| A program that calculates | OpenDroneMap is free and works without the internet. Pix4D, Metashape and DJI Terra do the same | Yes |
| `dtm.tif` | Bare ground: slopes, and where an observer stands | One of the two. |
| `dsm.tif` | Heights with roofs and trees: what stands in the way, and houses in 3D | Best both |
| `odm_orthophoto.tif` | The picture on the map | No |
| Roads and names, such as an OpenStreetMap extract | A drone does not give them | No |
| Points on the ground that were measured with a survey GNSS | Heights that fit other maps | No, but much better |

How large a computer you need depends on the number of photographs. As OpenDroneMap says it:

| Photographs | Memory |
|---|---|
| 40 | 4 GB |
| 250 | 16 GB |
| 500 | 32 GB |
| 1,500 | 64 GB |

Keep about 100 GB of the disk free. A few hundred photographs take hours.

## Fly the survey {#fly}

1. Check that you may fly there.
2. Plan straight lines, like mowing a lawn, a little beyond the edge of the area.
3. Set the overlap to **80 %** ahead and **70 %** to the side. Over woods, take 85 % both ways.
4. Keep the same height above the ground. In hills, use a flight plan that follows the terrain.
5. Point the camera straight down. For buildings, fly a second set of lines across the first, with the camera tilted.
6. Fly with even light: a high sun or thin cloud. Avoid wind that moves the trees.
7. Lock focus and exposure if the camera lets you. Look at a few photographs before you leave: a blurred one is useless.

Water, snow, bare sand and moving leaves have nothing that the program can recognise. Expect holes and wrong heights there.

::: How high to fly
Lower is finer, and takes more photographs. A common small camera gives about 3 cm for each pixel from 100 m, and about half of that from 50 m. Heights come out a few times coarser than the pixels. For sight lines, cells of 10 to 25 cm are plenty, because calculations use 12.5 cm at best.
:::

## Measure points on the ground {#ground-points}

Without them, the survey can lie 2 to 6 m off sideways and far more in height. With them it fits to a few centimetres.

1. Lay out 5 to 10 marks that are easy to see from the air.
2. Spread them over the whole area, 10 to 30 m inside its edge, some high and some low.
3. Measure each with a survey GNSS. Write down the coordinate system **and what the heights are measured from**.
4. Keep one or two out of the calculation, to check the result with.

::: The file that OpenDroneMap reads
Name it `gcp_list.txt` and put it beside the photographs. The first line is the coordinate system. Each other line is one mark in one photograph: east, north, height, the pixel across, the pixel down, and the name of the photograph. Each mark should be in at least five photographs.

`EPSG:32634`

`500100.25 4400200.50 312.40 2011 1504 DJI_0042.JPG`
:::

## Calculate the heights {#calculate}

These steps follow the documentation of OpenDroneMap. Its names may change with its version.

1. Put all photographs in one folder, with the file of the ground points if you have one.
2. Start the program with the options below.
3. Wait. Then take the files from the folders `odm_dem` and `odm_orthophoto`.

| Option | What it does |
|---|---|
| `--dsm` | Makes `odm_dem/dsm.tif`. It is off unless you ask |
| `--dtm` | Makes `odm_dem/dtm.tif` |
| `--dem-resolution 10` | Cells of the heights, in centimetres |
| `--orthophoto-resolution 5` | Pixels of the picture, in centimetres |
| `--gcp` | The file with the ground points, if it is elsewhere |

In WebODM, download the surface or terrain model as **raw** GeoTIFF. The coloured one is a picture and holds no heights.

In another program, export the DSM or DTM as GeoTIFF with 32-bit heights, and the orthomosaic as GeoTIFF, both with their coordinate system.

## Check the files {#check}

Before you rely on them, compare them with something that you know.

1. **Height:** read the height of a known point. Is it the same as on the map sheet, or tens of metres off?
2. **Place:** does a road crossing lie where it should?
3. **Holes:** are there gaps or spikes over water and at the edge?

> Many drones write a height above the take-off point, or above the ellipsoid, into the photographs. Then every height is off by the same amount. Find out which it is before you build, because the window will ask.

## Build the pack {#build}

1. Drop `dtm.tif`, `dsm.tif` and the picture on the map together, with roads and names if you have them.
2. Check the list: `dtm.tif` is {{new-pack:role.ground}}, `dsm.tif` is {{new-pack:role.surface}}, and the picture stands under {{new-pack:files.picture}}. Press {{new-pack:files.next}}.
3. For {{new-pack:area.datum}}, choose what you found out. Raw GNSS heights are {{new-pack:datums.ellipsoid}}.
4. For {{new-pack:area.error}}, type the difference that you saw at your check points. Without ground points, type a few metres.
5. Under {{new-pack:quality.label}}, leave {{new-pack:quality.exact}}. It keeps every pixel of the picture. [More about this](#pack/quality).
6. Press {{new-pack:area.build}}.

{{start:new-pack}}

A survey is small. To see the ground around it too, give coarser heights of the region in the same step, or [add the survey to a pack that you have](#heights/better). If you add it to a pack that you have, give only `dtm.tif`: there all heights count as the ground, and the picture is not taken. Its cells mostly become 1 m or 2 m. A pack of the survey alone keeps cells of 12.5 cm.

::: An example: 225 photographs of a quarry
These files came from OpenDroneMap for an area of 630 by 620 m, without ground points, and were made into an exact pack.

| File | Detail | Size |
|---|---|---|
| `dtm.tif`, `dsm.tif` | Cells of 10 cm | About 50 MB each |
| `odm_orthophoto.tif` | Pixels of 5 cm | 177 MB |

- No pixel of the picture was lost.
- Heights were within 1.1 cm of the file at 95 of 100 places, and 2 m off at the most, beside sheer edges.
- The heights fit each other well. All together they can be tens of metres off, because no ground points were measured.
- Some bushes and trees were still in the ground model.
- At the edge, where few photographs overlap, the heights had stripes.
:::

## If something is wrong {#wrong}

| What you see | Why, and what to do |
|---|---|
| The heights are listed as a picture | You have the coloured model. Export the raw one |
| Everything is tens of metres too high or too low | Wrong choice for what heights are measured from. Build again |
| The ground is shaped like a bowl or a dome | Too few ground points or too little overlap. Add points in the middle and a second flight across |
| Steps along the edge with other heights | The two are measured from different heights, or the survey has no ground points |
| Nothing is seen past the first trees | That is what the surface model says. To see as if nothing stood there, switch {{terrain-tools:block.label}} off in the card. The switch is missing if you gave only `dsm.tif`: then build a pack with `dtm.tif` too |
| Walls look smeared in 3D | Heights have no walls, and the photographs were taken from above. This is normal |
| Stripes along the edge | Too few photographs overlap there. Fly farther beyond the edge, or pull the area in |
| It takes very long or the disk fills up | Take 25 cm cells, or a smaller area |
