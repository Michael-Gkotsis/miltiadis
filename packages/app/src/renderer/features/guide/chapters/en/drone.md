# Make a pack from a drone survey

The photographs themselves cannot go into the application. A second program turns them into heights and one aerial picture, and Miltiadis makes the pack from those files.

{{figure:drone-survey}}

## The whole way {#way}

1. **Fly** the area with photographs that [overlap](#drone/fly).
2. **Calculate**: give all photographs to a program such as OpenDroneMap. It takes hours, and [asks for a few options](#drone/calculate).
3. **Keep** three of the files that it makes: `dtm.tif`, `dsm.tif` and `odm_orthophoto.tif`. [What each is for](#drone/files).
4. **Check** them [against something that you know](#drone/check).
5. **Build** [the pack](#drone/build): drop the three on the map together, answer what the heights are measured from, and press {{new-pack:area.build}}. It takes minutes.

If someone else flew the survey, ask for those three files, **what the heights are measured from**, and whether ground points were used. Then start at step 4.

## What you need {#need}

| Thing | What for | Needed? |
|---|---|---|
| A drone with a camera that writes its position into each photograph | The survey | Yes |
| A program that calculates | OpenDroneMap is free and works without the internet once it is installed. Pix4D, Metashape and DJI Terra do the same | Yes |
| Points on the ground that were measured with a survey GNSS | Heights that fit other maps | No, but much better |
| Roads and names, such as an OpenStreetMap extract | A drone does not give them | No |

How large a computer you need depends on the number of photographs. As OpenDroneMap says it:

| Photographs | Memory, at least |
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

Without them, the survey can lie 2 to 6 m off sideways and far more in height. With them it fits to about a decimetre.

1. Lay out 5 to 10 marks that are easy to see from the air.
2. Spread them over the whole area, 10 to 30 m inside its edge, some high and some low.
3. Measure each with a survey GNSS. Write down the coordinate system **and what the heights are measured from**.
4. Keep one or two out of the calculation, to check the result with.

::: The file that OpenDroneMap reads
Name it `gcp_list.txt` and put it beside the folder `images`. Among the photographs it is not found, and no message says so. In WebODM, choose it together with the photographs. The first line is the coordinate system. Each other line is one mark in one photograph: east, north, height, the pixel across, the pixel down, and the name of the photograph. Each mark should be in at least five photographs.

`EPSG:32634`

`500100.25 4400200.50 312.40 2011 1504 DJI_0042.JPG`

Finding the pixels by hand is slow. The documentation of OpenDroneMap names programs for it, in which you click the mark in each photograph and get the finished file.
:::

## Calculate the heights {#calculate}

These steps are for OpenDroneMap. Its names may change with its version.

1. Put all photographs in a folder named `images`, inside a folder with the name of the survey. If you have a file of ground points, put it beside the folder `images`, not into it.
2. Start the program with the options below.
3. Wait. Then take [the files](#drone/files).

| Option | What it does |
|---|---|
| `--dsm` | Makes `dsm.tif`. It is off unless you ask |
| `--dtm` | Makes `dtm.tif`, and marks in the laser points which are ground. It is off too |
| `--dem-resolution 10` | Cells of the heights, in centimetres |
| `--orthophoto-resolution 5` | Pixels of the picture, in centimetres |
| `--gcp` | The file with the ground points, if it is elsewhere |

> Without `--dsm` and `--dtm` you get a picture and no height files. Then use the [laser points](#drone/some), or start the program again with both.

**On Windows**

1. Download the setup from the releases page of OpenDroneMap, and install it. After that it needs no internet.
2. Open the **ODM Console**.
3. With the photographs in `C:\surveys\quarry\images`, type this on one line:

`run C:\surveys\quarry --dsm --dtm --dem-resolution 10 --orthophoto-resolution 5`

The files are then in folders of `C:\surveys\quarry`.

**With windows instead of commands**, use WebODM or OpenDroneMap Desktop: make a new task, choose the photographs, and switch on `dsm` and `dtm` in its options before you start it.

::: With Docker, also on Linux and Mac
Docker Desktop is free for a person or a small firm; public bodies and large firms need a paid licence.

`docker run -ti --rm -v c:/surveys:/datasets opendronemap/odm --project-path /datasets quarry --dsm --dtm --dem-resolution 10 --orthophoto-resolution 5`
:::

In WebODM, download the surface or terrain model as **raw** GeoTIFF. The coloured one is a picture and holds no heights.

In another program, export the DSM or DTM as GeoTIFF with 32-bit heights, and the orthomosaic as GeoTIFF, both with their coordinate system.

## Which files to keep {#files}

| File of OpenDroneMap | What it is | Give it to Miltiadis? |
|---|---|---|
| `odm_dem/dtm.tif` | Heights of the bare ground: slopes, and where an observer stands | Yes |
| `odm_dem/dsm.tif` | Heights with roofs and trees: what stands in the way, and houses in 3D | Yes |
| `odm_orthophoto/odm_orthophoto.tif` | The aerial picture, for the map | Yes |
| `odm_georeferencing/odm_georeferenced_model.laz` | The points that the heights were made from | It does no harm, but the pack gets larger. The ground stays that of `dtm.tif`. [Without the two height files](#drone/some) it takes their place |
| The photographs, and the 3D model in `odm_texturing` | | No, they cannot be read. Keep the photographs, to calculate again |

## If you have only some of them {#some}

A pack needs heights. The rest can be missing.

| You have | What you get |
|---|---|
| All three | Everything: true slopes, sight lines that roofs and trees stop, the picture, and houses in 3D |
| `dtm.tif` and `dsm.tif` | The same without the picture |
| The `.laz` alone | Nearly the same as both height files: ground, and what stands on it. Add the picture if you have it |
| `dtm.tif` alone | Slopes and contours are right, but sight lines go through houses and trees |
| `dsm.tif` alone | Roofs and trees count as ground: sight lines stop at them, but slopes show every house, and an observer in a wood stands on the tree tops |
| The picture alone | No pack yet. Add heights of the area from [another source](#heights/cells) |
| The photographs alone | No pack yet. [Calculate](#drone/calculate) first |

Points of other programs work in the same way, also as `.ply`, `.xyz`, `.txt`, `.pcd` or `.e57`. These mostly do not say their coordinate system, so the window asks for it.

A `.laz` that was made without `--dtm`, or by another program, often does not say which points are ground. Then the application [estimates it](#pack-files/points), and says so.

The list may call the coordinate system of a `.laz` from OpenDroneMap "unknown". Only its name is missing: the file is put on its right place.

## Check the files {#check}

Before you rely on them, compare them with something that you know. The quickest way is a first pack from `dtm.tif` and the picture, made in a few minutes with {{new-pack:datums.msl}} chosen: it shows the heights as they stand in the file.

1. **Height:** put the pointer on a point whose height you know, such as a crossing with a height on the map sheet. The status bar says the height. Is it the same, or tens of metres off?
2. **Place:** does a road crossing lie where it should?
3. **Holes:** are there gaps or spikes over water and at the edge?

> Many drones write a height above the take-off point, or above the ellipsoid, into the photographs. Then every height is off by about the same amount. Inside the survey, slopes and sight lines still hold. The trouble begins beside other heights, or when you read a height.

## Build the pack {#build}

1. Drop `dtm.tif`, `dsm.tif` and the picture on the map together, with roads and names if you have them. You can also drop the whole folder of the survey: photographs, 3D models and working files are set aside, and the list says so.
2. Check the list: `dtm.tif` is {{new-pack:role.ground}}, `dsm.tif` is {{new-pack:role.surface}}, and the picture stands under {{new-pack:files.picture}}. Press {{new-pack:files.next}}.
3. Type a {{new-pack:area.name}}. Else the pack is called after the file, such as "dtm".
4. For {{new-pack:area.datum}}, choose what the ground points were measured from. Without ground points: {{new-pack:datums.ellipsoid}} if the heights were tens of metres off and this puts them right, else {{new-pack:datums.msl}}.
5. Leave {{new-pack:area.error}} as it is filled in, or type how far your check points differ from each other. Type a few metres only if the survey lies beside other heights and was not measured with ground points: then many answers are called uncertain.
6. Under {{new-pack:quality.label}}, leave {{new-pack:quality.exact}}. It keeps every pixel of the picture. [More about this](#pack/quality).
7. Press {{new-pack:area.build}}.

{{start:new-pack}}

A survey is small. To see the ground around it too, give coarser heights of the region in the same step, or [add the survey to a pack that you have](#heights/better). If you add it to a pack that you have, give only `dtm.tif`: there all heights count as the ground, and the picture is not taken. Its cells mostly become 1 m or 2 m. A pack of the survey alone keeps cells of 12.5 cm if the files are that fine. The larger the pack, [the coarser its finest cells](#pack/size).

::: An example: 225 photographs of a quarry
OpenDroneMap calculated these files with the options above, for an area of 630 by 620 m, without ground points. Each row was made into an exact pack, with the original files kept in it.

| Given | Time | Pack | How close it came |
|---|---|---|---|
| `dtm.tif`, `dsm.tif`, picture | 4 minutes | 481 MB | Ground within 1.1 cm at 95 of 100 places |
| `.laz` alone | 5 minutes | 226 MB | Ground within 34 cm of `dtm.tif` at 95 of 100 places, counted from the same reference |
| `.laz` and picture | 6 minutes | 564 MB | The same |
| All four | 8 minutes | 655 MB | The ground is that of `dtm.tif` |
| `dtm.tif` alone | 1 minute | 75 MB | Ground within 1.1 cm |

- No pixel of the picture was lost.
- Beside sheer edges the ground was up to 2 m off, and roofs and trees up to 8 m. From the `.laz` alone it was 3 m and 9 m.
- For a `.laz` the window says that the heights are the same to the centimetre. It compares them with the points themselves, not with `dtm.tif`.
- The heights fit each other well. All together they can be tens of metres off, because no ground points were measured.
- Some bushes and trees were still in the ground model.
- At the edge, where few photographs overlap, the heights had stripes.
:::

## If something is wrong {#wrong}

| What you see | Why, and what to do |
|---|---|
| The photographs stand under {{new-pack:files.unusable}} | They are single photographs without a place on the map. [Calculate](#drone/calculate) first |
| The heights are listed as a picture | You have the coloured model. Export the raw one |
| Everything is tens of metres too high or too low | Build again with another choice for what the heights are measured from. If none fits, the survey counts from somewhere else, such as the take-off point. Calculate it again with ground points, or measure the difference at a known point and take it off both height files in a map program such as QGIS |
| The ground is shaped like a bowl or a dome | Too few ground points or too little overlap. Add points in the middle and a second flight across |
| Steps along the edge with other heights | The two are measured from different heights, or the survey has no ground points |
| Nothing is seen past the first trees | That is what the surface model says. To see as if nothing stood there, switch {{terrain-tools:block.label}} off in the card. The switch is missing if you gave only `dsm.tif`: then build a pack with `dtm.tif` too |
| Walls look smeared in 3D | Heights have no walls, and the photographs were taken from above. This is normal |
| Stripes along the edge | Too few photographs overlap there. Fly farther beyond the edge, or pull the area in |
| The calculation takes very long or fills the disk | Give it fewer photographs or a smaller area |
| The pack is too large | The picture takes most of it. Choose {{new-pack:quality.smaller}}, switch {{new-pack:quality.keep}} off, or calculate the picture with pixels of 10 cm |
