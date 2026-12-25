# Files and formats

Give the application the files as they are. It finds out what each one is, converts coordinate systems by itself and unpacks zips.

## Heights {#heights}

A height file is a grid in which each cell holds a height.

| Format | Endings |
|---|---|
| GeoTIFF, also very large ones | `.tif`, `.tiff` |
| DTED | `.dt0`, `.dt1`, `.dt2` |
| SRTM tiles | `.hgt` |
| ASCII grid | `.asc` with its `.prj` |
| Points on a regular grid | `.xyz` with a `.prj` |
| ERDAS Imagine | `.img` |
| Arc/Info binary grid, SAGA, Surfer, USGS DEM, ERS, NITF, VRT | several |

At least one height file is needed. Give several when they lie side by side, or when a small one is finer: the finest one counts where they overlap.

> The heights must be numbers, not colours. A picture of heights, painted in colours or in greys of 0 to 255, is taken for a picture of the ground. The other way round, one band of a satellite picture with 16 bits is taken for heights: leave such a file out.

## Roads, water, buildings, names {#features}

| Format | Endings |
|---|---|
| OpenStreetMap | `.osm.pbf`, `.osm` |
| GeoPackage | `.gpkg` |
| Shapefile, with all its parts | `.shp` with `.shx`, `.dbf`, `.prj` |
| GeoJSON | `.geojson`, `.json` |
| KML | `.kml` |
| GPX, GML, FlatGeobuf, MapInfo, DXF, DGN | `.gpx`, `.gml`, `.fgb`, `.tab`, `.mif`, `.dxf`, `.dgn` |
| Esri file geodatabase | a folder ending in `.gdb` |
| Tables with coordinates | `.csv` |

An OpenStreetMap extract of your region is the easiest: one file holds roads, water, buildings and names, and the application knows its words.

## Your own shapes {#own}

A shape needs to say what it is. The application looks in this order:

1. The words of OpenStreetMap in its columns, such as `highway` or `waterway`.
2. The codes of CORINE land cover, in a file or layer named `corine` or `clc`.
3. The name of the file or the layer, in English or in Greek, such as `roads`, `rivers`, `lakes`, `buildings`, `forest`, `peaks` or `places`.

So the simplest way is one file for each kind, named after what it holds: `roads.shp`, `buildings.shp`. A column named `name` gives the names.

Railways, power lines, walls and contour lines are left out: the map has no place for them yet. Contours are made from the heights.

## Picture of the ground {#picture}

| Format | Endings |
|---|---|
| GeoTIFF with colours | `.tif`, `.tiff` |
| JPEG, PNG, WebP or BMP with a world file | `.jpg` with `.jgw`, `.png` with `.pgw` |
| MBTiles, GeoPackage with tiles | `.mbtiles`, `.gpkg` |

A plain photograph has no place on the earth and cannot be used. Land cover as a grid of codes is shown as a picture only, so give woods and fields as shapes.

## What cannot be read {#not-read}

| You have | Do this |
|---|---|
| JPEG 2000 (`.jp2`), ECW, MrSID | Save it as GeoTIFF in a map program |
| Point cloud (`.las`, `.laz`) | Make a height grid from it, as GeoTIFF |
| Photographs from a drone | [Calculate heights and a picture](#drone) first |
| KMZ with roads or places | Unpack it like a zip, and give the `.kml` inside |
| DWG | Save it as DXF or GeoPackage |
| PDF, Excel | Ask for the data behind it |
| NetCDF, HDF | Save the height layer as GeoTIFF |

QGIS is a free map program that can do most of this. It works without the internet once it is installed.

## Many files, folders and zips {#many}

- Choose or drop up to 200 files at once.
- A folder is read down to four folders deep.
- A zip is unpacked for you. Its files count like any others.
- Drop the parts of one file together: a Shapefile without its `.prj` does not say where it lies.

::: Technical details
- GeoTIFF may be compressed with Deflate, LZW, PackBits, JPEG, WebP, LERC or Zstandard. LZMA and JPEG XL are not read.
- A file with one band that is not 8 bits deep is taken for heights. Several bands, 8 bits, or a palette make it a picture.
- Every coordinate system that states its EPSG code or its full definition is converted.
- Heights in international or US survey feet, and scaled heights, are converted to metres when the file says so.
- Heights must lie between −1,000 and 9,000 m.
- Greek letters in old Shapefiles are found out even without a `.cpg` file.
- A zip may hold up to 10,000 files. 512 MB of the disk are always kept free.
:::
