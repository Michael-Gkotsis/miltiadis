# Files and formats

Give the application the files as they are. It finds out what each one is, converts coordinate systems by itself and unpacks zips.

## Heights {#heights}

A height file is a grid in which each cell holds a height.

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

At least one height file is needed. Give several when they lie side by side, or when a small one is finer: the finest one counts where they overlap. Heights of the ground and heights with roofs and trees [go together](#heights/which).

> The heights must be numbers, not colours. A picture of heights, painted in colours or in greys of 0 to 255, is taken for a picture of the ground. The other way round, one band of a satellite picture with 16 bits is taken for heights: leave such a file out.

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
| CAD drawing, MapInfo exchange | `.dxf`, `.mif` |
| Esri file geodatabase | a folder ending in `.gdb` |

An OpenStreetMap extract of your region is the easiest: one file holds roads, water, buildings and names, and the application knows its words.

## Heights of buildings and trees {#objects}

With outlines of buildings, or a file of tree heights, the application lets buildings and woods hide what lies behind them. Their heights are mostly estimates:

- **A height in the file** counts first. It is read from a column such as `height`, in metres above the ground.
- **A number of floors**, such as `building:levels`, is multiplied by the height of one floor.
- **Only an outline**: the building gets the typical height, 8 m unless you type another one in the step Area and details.
- **Trees** come from a grid with the height of the trees above the ground. A file with `chm` or `canopy` in its name is taken for one, and you can say it of any height file. Without it, trees hide nothing.

Heights that were measured from above with roofs and trees, such as a DSM, count before every estimate. Where one covers the whole area, nothing is estimated.

## Your own shapes {#own}

A shape needs to say what it is. The application looks in this order:

1. The words of OpenStreetMap in its columns, such as `highway` or `waterway`.
2. The codes of CORINE land cover, in a file or layer named `corine` or `clc`.
3. The name of the file or the layer, in English or in Greek, such as `roads`, `rivers`, `lakes`, `buildings`, `forest`, `peaks` or `places`.

So the simplest way is one file for each kind, named after what it holds: `roads.shp`, `buildings.shp`. If the name does not say it, the window asks, and your answer counts for the whole file. A column named `name` gives the names.

For a **table**, name the columns `longitude` and `latitude` for degrees, or `x` and `y` for metres. Its rows become places with names, or summits if you say so.

Railways, power lines, walls and contour lines have no sign of their own on the map yet. In a file that says what they are, they are left out. Contours are made from the heights.

## Picture of the ground {#picture}

| Format | Endings |
|---|---|
| GeoTIFF with colours | `.tif`, `.tiff` |
| MBTiles, GeoPackage with tiles | `.mbtiles`, `.gpkg` |
| Picture with its world file | `.jpg` with `.jgw`, `.png` with `.pgw`, `.tif` with `.tfw` |

A plain photograph has no place on the earth and cannot be used. A world file says where the picture lies, but not in which coordinate system: a `.prj` file with the same name says it, or you choose it in the window. Land cover as a grid of codes is shown as a picture only, so give woods and fields as shapes.

## What cannot be read {#not-read}

| You have | Do this |
|---|---|
| JPEG 2000 (`.jp2`), ECW, MrSID | Save it as GeoTIFF in a map program |
| Point cloud (`.las`, `.laz`) | Make a height grid from it, as GeoTIFF |
| Photographs from a drone | [Calculate heights and a picture](#drone) first |
| Points of heights that do not stand in even rows | Make a height grid from them in a map program |
| CAD drawing as `.dwg`, or a `.dgn` that is refused | Save it as `.dxf` or GeoPackage |
| Excel | Save it as `.csv` |
| PDF | Ask for the data behind it |
| NetCDF, HDF | Save the height layer as GeoTIFF |

QGIS is a free map program that can do most of this. It works without the internet once it is installed.

## Many files, folders and zips {#many}

- A pack takes up to 200 files. Any beyond that are left out.
- A folder is read down to four folders deep.
- A zip is unpacked for you. Its files count like any others.
- Drop the parts of one file together: without its `.prj`, a file may not say its coordinate system, and the window has to ask you.

::: Technical details
- GeoTIFF may be compressed with Deflate, LZW, PackBits, JPEG, WebP, LERC or Zstandard. LZMA and JPEG XL are not read.
- A file with one band that is not 8 bits deep is taken for heights. Several bands, 8 bits, or a palette make it a picture.
- Every coordinate system that states its EPSG code or its full definition is converted.
- Heights in international or US survey feet, and scaled heights, are converted to metres when the file says so.
- Heights must lie between −1,000 and 9,000 m.
- Greek letters in old Shapefiles are found out even without a `.cpg` file.
- A zip may hold up to 10,000 files. It is unpacked only while 512 MB of the disk stay free.
:::
