# Files and formats

Give the application the files as they are. It finds out what each one is, converts coordinate systems by itself and unpacks zips.

## Heights {#heights}

A height file is mostly a grid in which each cell holds a height. Laser points and contour lines give heights too.

| Format | Endings |
|---|---|
| GeoTIFF, also very large ones | `.tif`, `.tiff` |
| DTED | `.dt0`, `.dt1`, `.dt2` |
| SRTM tiles | `.hgt` |
| ASCII grid | `.asc`, best with its `.prj` |
| Points of heights in even rows, as text | `.xyz`, best with its `.prj` |
| ERDAS Imagine | `.img` |
| GeoPackage with a grid of heights | `.gpkg` |
| ESRI or ENVI binary grid, with all its parts | `.bil`, `.bin` |
| Surfer, SAGA, ERS | `.grd`, `.sdat`, `.ers` |
| NITF, VTP terrain | `.ntf`, `.bt` |
| [Laser and drone points](#pack-files/points) | `.laz`, `.las`, `.ply`, `.e57`, `.pcd`, and as text `.xyz`, `.txt`, `.csv` |
| [Contour lines and spot heights](#pack-files/lines) | `.shp`, `.gpkg`, `.geojson`, `.csv`, `.dxf` |

At least one height file is needed. Give several when they lie side by side, or when a small one is finer: the finest one counts where they overlap. Heights of the ground and heights with roofs and trees [go together](#heights/which).

> The heights must be numbers, not colours. A picture of heights, painted in colours or in greys of 0 to 255, is taken for a picture of the ground. The other way round, one band of a satellite picture as a GeoTIFF with 16 bits is taken for heights: leave such a file out.

## Laser points {#points}

One file of laser points, from an aircraft or a drone, gives the ground and what stands on it: trees and buildings hide what lies behind them, as measured.

- **Points that their maker sorted** say which of them are ground. Surveys from aircraft mostly do, and OpenDroneMap does when it [was asked for the ground model](#drone/calculate). That ground is taken as it is. Around a hole, such as below a large building, the ground is filled in from its edges.
- **Points that nobody sorted**, as drone programs often make them, get a ground that the application works out. The list and the finished pack say that it is an estimate. It is good to a few decimetres nearly everywhere, and some spots can be metres off: ramps, bridges and very large roofs can stay in the ground.

The cells of the ground are as large as the usual distance between the points. Reading 20 million points takes up to a minute.

Two things are not in the points: a picture of the ground, and often what the heights are measured from. Drop the picture with them, and [answer the window](#heights/measured-from).

## Contour lines and spot heights {#lines}

Lines of equal height and points with a height become one ground. The application takes them for heights when the file or its layer is named after them, such as `contours` or `spot heights`, and a column such as `elevation` or `z` holds the number. If it does not see that, choose {{new-pack:shapes.height}} beside the file.

Between the lines nothing was measured. The list says how far off the ground is there, usually: the application leaves out some of the lines, works out the ground without them, and compares. Give the lines and the points of an area together, because the points give the hilltops and the valley floors.

## Drawings of CAD programs {#cad}

A `.dxf` drawing holds many layers. The application asks once for the coordinate system that it was drawn in, and then shows each layer with what it holds.

**In the CAD program**

1. Check that the drawing is in real coordinates of the map, mostly metres. A drawing that begins at 0,0 or is in millimetres lands somewhere else on the earth, mostly without a message. Move or scale it in the CAD program first.
2. Give each kind of thing a layer of its own, with a name that says it.
3. Check that contour lines have their height entered. A label beside the line is not enough. A spot height may have it entered, or be a text that is the number; then keep these texts on a layer of their own.
4. Save it as DXF.

**In the window**

1. Drop the `.dxf`, and choose the coordinate system.
2. Look through the layers. The application goes by their names, in English and in Greek, such as `ROADS`, `BUILDINGS` or `CONTOURS`. Change any that is wrong, and choose {{new-pack:drawing.none}} for frames, dimensions and notes.

Buildings and lakes must be closed lines or filled areas. Lines and points whose height was entered can be heights, and so can texts that are a number, such as the label of a spot height. A `.dwg` cannot be read.

With contour lines or spot heights, one drawing is enough for a pack: the ground is worked out between them. Without any, drop a file of heights with it.

## Roads, water, buildings, names {#features}

| Format | Endings |
|---|---|
| OpenStreetMap | `.osm.pbf`, `.osm` |
| GeoPackage | `.gpkg` |
| Shapefile, with all its parts | `.shp` with `.shx`, `.dbf`, `.prj` |
| GeoJSON | `.geojson`, `.json` |
| KML | `.kml` |
| KMZ | `.kmz` |
| GPX, GML, FlatGeobuf, MapInfo | `.gpx`, `.gml`, `.fgb`, `.tab` |
| Table of points with columns for the coordinates | `.csv` |
| [CAD drawing](#pack-files/cad) | `.dxf` |
| MapInfo exchange | `.mif` |
| Esri file geodatabase | a folder ending in `.gdb` |

An OpenStreetMap extract of your region is the easiest: one file holds roads, water, buildings and names, and the application knows its words.

## Heights of buildings and trees {#objects}

With outlines of buildings, or a file of tree heights, the application lets buildings and woods hide what lies behind them. Their heights are mostly estimates:

- **A height in the file** counts first. It is read from a column such as `height`, in metres above the ground.
- **A number of floors**, such as `building:levels`, is multiplied by the height of one floor.
- **Only an outline**: the building gets the typical height, 8 m unless you type another one in the step Area and details.
- **Trees** come from a grid with the height of the trees above the ground. A file with `chm` or `canopy` in its name is taken for one, and you can say it of any height file. Without it, trees hide nothing.

Heights that were measured from above with roofs and trees, such as a DSM, count before every estimate. Where one covers the whole area, nothing is estimated, except in holes of that file.

## Your own shapes {#own}

A shape needs to say what it is. The application looks in this order:

1. The words of OpenStreetMap in its columns, such as `highway` or `waterway`.
2. The codes of CORINE land cover, in a file or layer named `corine` or `clc`.
3. The name of the file or the layer, in English or in Greek, such as `roads`, `rivers`, `lakes`, `buildings`, `forest`, `peaks` or `places`.

So the simplest way is one file for each kind, named after what it holds: `roads.shp`, `buildings.shp`. If the name does not say it, the window asks, and your answer counts for the whole file. A column named `name` gives the names.

For a **table**, name the columns `longitude` and `latitude` for degrees, or `x` and `y` for metres. Its rows become places with names, or summits if you say so.

Railways, power lines and walls have no sign of their own on the map yet. In a file that says what they are, they are left out. [Contour lines](#pack-files/lines) are heights: the contours on the map are made anew from the heights of the pack.

## Picture of the ground {#picture}

| Format | Endings |
|---|---|
| GeoTIFF with colours | `.tif`, `.tiff` |
| MBTiles, GeoPackage with tiles | `.mbtiles`, `.gpkg` |
| JPEG 2000, as satellite pictures and many national photos come | `.jp2`, `.j2k` |
| Picture with its world file | `.jpg` with `.jgw`, `.png` with `.pgw`, `.tif` with `.tfw` |

A plain photograph has no place on the earth and cannot be used. A world file says where the picture lies, but not in which coordinate system: a `.prj` file with the same name says it, or you choose it in the window.

## Land cover {#cover}

A land cover map says for each cell what grows or stands there. The application knows these four by the names that their publishers give the files, so leave the names as they are:

| Map | File name |
|---|---|
| ESA WorldCover, cells of 10 m, the whole world | `ESA_WorldCover_10m_2021_v200_…_Map.tif` |
| The yearly map of Esri and Impact Observatory, cells of 10 m | `34T_2023.tif` |
| CORINE Land Cover, Europe | With `CLC` and the year, such as `U2018_CLC2018_….tif` |
| CLCplus Backbone, Europe | With `CLCplus` |

It gives the kind of ground at the bottom of the window, wood, fields or sand, where your roads and shapes say nothing. It is not drawn on the map: for woods and fields that you can see, give shapes. With several of them, the one with the smallest cells counts first, and the others fill its gaps. Give them as GeoTIFF or as a grid of ArcGIS, not as JPEG 2000. Any other grid of numbers for land cover is taken for a picture or for heights, so remove it from the list.

## What cannot be read {#not-read}

| You have | Do this |
|---|---|
| ECW, MrSID | Save it as GeoTIFF in a map program |
| Photographs from a drone | [Calculate heights and a picture](#drone) first |
| All points of a drone survey as a `.csv` with nothing but `x`, `y` and `z` | Name it `.xyz` or `.txt`. As a `.csv` it is taken for measured points of the ground, and every tree top would count |
| Points as text that are refused | Name the columns `x`, `y` and `z` in the first line, with heights in metres, or export the points as `.laz` |
| Maps of warmth or of plant health, such as NDVI | They hold no heights, and the map has no use for them |
| CAD drawing as `.dwg`, or a `.dgn` that is refused | Save it as `.dxf` or GeoPackage |
| Excel | Save it as `.csv` |
| PDF | Ask for the data behind it |
| NetCDF, HDF | Save the height layer as GeoTIFF |

QGIS is a free map program that can do most of this. It works without the internet once it is installed.

## Many files, folders and zips {#many}

- A pack takes up to 2,000 files. Any beyond that are left out, and the window says so. Build another pack from them: the map shows packs side by side as one.
- Of a folder, the files in it and in three folders below one another are read. Deeper ones are left out.
- A zip is unpacked for you. Its files count like any others.
- Drop the parts of one file together: without its `.prj`, a file may not say its coordinate system, and the window has to ask you.

::: Technical details
- GeoTIFF may be compressed with Deflate, LZW, PackBits, JPEG, WebP, LERC or Zstandard. LZMA and JPEG XL are not read.
- A file with one band that is not 8 bits deep is taken for heights. Several bands, 8 bits, or a palette make it a picture, and so does JPEG 2000. The land cover maps named above are neither.
- Laser points: LAS 1.0 to 1.4, plain or as LAZ. Points marked as noise, withheld or wires count for nothing. Water counts as ground.
- Points as text: east, north and height in the first three columns, or columns that the first line names in English or Greek. When it is not certain which column is the height, a `.txt` or `.xyz` is refused: two kinds of height, heights in feet, a name that is not known. A `.csv` with feet in the name of its column is converted, and one with two kinds of height is listed as places.
- DXF: every version that is text. Greek letters are read by the version and the code page of the drawing. Only the model space counts, and printed sheets are left out. A height of exactly 0 among lines that all lie above 20 m counts as not entered. A drawing that was cut off is refused. What the application cannot read in it, such as some curves, is left out.
- Every coordinate system that states its EPSG code or its full definition is converted.
- Heights in international or US survey feet, and scaled heights, are converted to metres when the file says so. Laser points, contour lines, spot heights and drawings without a unit for their heights have that of their coordinate system, unless a column names one, such as `elev_ft` or `z_m`. Look at the lowest and highest height in the list.
- A comma in a number is a decimal comma, unless most numbers of the column can only be read with commas that part thousands, such as 1,200.5. Best write 1200 without one. The numbers −9999, −32767, −32768 and −99999 count as not measured.
- Heights must lie between −1,000 and 9,000 m.
- Greek letters in old Shapefiles are found out even without a `.cpg` file.
- A zip may hold up to 10,000 files. It is unpacked only while 512 MB of the disk stay free.
:::
