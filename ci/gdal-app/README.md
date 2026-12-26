# The GDAL that ships in the application

`build.sh` builds it from source, on Linux, for Linux and for Windows x64 (M02-T27; [ADR-0057](../../docs/decisions/0057-map-packs-in-the-application.md)). Our own builds of packs keep the larger set of `ci/gdal.lock`.

```bash
bash ci/gdal-app/build.sh linux     # about 14 minutes on 4 cores; the folder is the last line
bash ci/gdal-app/build.sh windows   # longer; most of it is GDAL itself
```

A finished set is kept under a key of the files in this folder, so a second call only prints its place. The tests of the pack builder run with it where it is built (`built.sh`), and with the set of `ci/gdal.lock` elsewhere, which is slower.

## What is in it

| File | Holds |
|---|---|
| `gdalinfo`, `ogrinfo`, `gdalwarp`, `gdal_contour`, `ogr2ogr`, `gdal` | The programs that the pack builder starts |
| `libgdal` | GDAL 3.13.4 with PROJ, SQLite, Expat, WebP, zlib, libpng, libjpeg-turbo, LERC, Zstandard, json-c and the C++ runtime inside, and all data files embedded |
| `libgeos_c` | GEOS, alone in its file, so that a user can replace it (LGPL-2.1); it shows only its C functions |
| `licences/` | The licence texts of everything above; `parts.txt` has the notices of the smaller parts inside GDAL and GEOS |
| `data/` | The one file that GDAL looks for on the disk |

The formats are those in which a planner's own files come, and the few that the builder writes:

| | Read |
|---|---|
| Elevation and pictures | GeoTIFF (also BigTIFF; Deflate, LZW, PackBits, JPEG, WebP, LERC, Zstandard), DTED, SRTM `.hgt`, Arc/Info ASCII and binary grids, ERDAS `.img`, XYZ, ERS, NITF, SAGA, Surfer, USGS DEM, BMP, PNG, JPEG, WebP, MBTiles, GeoPackage, KMZ overlays, VRT |
| Roads, borders and other lines | Shapefile, GeoPackage, SQLite, GeoJSON, FlatGeobuf, GML, GPX, KML, MapInfo TAB and MIF, DXF, DGN, Esri file geodatabase, Arc/Info coverages, CSV, OpenStreetMap, PMTiles, MVT |

Names in the old Greek encodings (ISO 8859-7, Windows-1253) are read on both systems. The runner switches off (`UNUSED_FORMATS` in `process-runner.ts`) some raw formats that come with these and that nobody needs. There is no network code: neither library asks the system for a socket. SQLite cannot load an extension, and GDAL reads no settings file. Linux needs glibc 2.35 or later (Ubuntu 22.04), Windows needs nothing but the system.

| | Linux | Windows |
|---|---|---|
| Unpacked | 44 MB | 42 MB |
| As a part of an installer (xz) | 10.7 MB | 10.1 MB |

**Not in it**, so the application must say which format a file has and that it cannot read it:

- JPEG 2000 (`.jp2`, the format of Sentinel-2 pictures), because OpenJPEG has open security findings; NITF files with such pictures inside.
- ECW and MrSID, which are not free.
- GeoTIFF compressed with LZMA or JPEG XL, which is rare; GIF, HDF, NetCDF, PDF, XLSX and DWG.
- A `.kmz` with roads or places: it is a zip, and the `.kml` inside is read once it is unpacked. Of a `.kml`, the names and descriptions are read, not the extra fields.
- The functions of SpatiaLite in SQL, `ST_Subdivide` among them (`build-area.ts` uses it; it works with our development GDAL alone).

**Differences from the full GDAL of `ci/gdal.lock`:** a pack with pictures in PNG gets another content hash, because the two compress with different versions of zlib; a warp may differ in the last digit of a floating-point value. Both are right; a pack that must have the same hash is built with the same set. The development GDAL does not have our patch of libgeotiff. With the patch a damaged list of coordinate keys is refused, and the picture itself is still read, without its place.

**Names in old encodings:** the encoding comes from the `.cpg` file beside a Shapefile, in any usual spelling (`1253`, `windows-1253`, `ANSI 1253`, `greek`, `ISO-8859-7`), with the same result on both systems (`encoding-names.patch`). Without a `.cpg` file nobody can know it, and T26 has to let the planner choose.

**Heights are taken as they stand.** The set holds no geoid grids, so it cannot turn heights above the ellipsoid into heights above the sea, and GDAL does not say so when asked to.

## How it is checked

The sample pack (`packs/sample-public-01.json`, without its analysis grid) has the same content hash from the full GDAL, from the Linux set and from the Windows set: `a32700d57c3a2e31b068ac7fe374e225822d27c8cb2bc685944805738ddaea32`. Both sets also read one small file of each format that our full GDAL can write (Greek names, checksums of the cells), with equal results. The Windows set ran under Wine with a Greek folder name; it has not run on a real Windows yet: the owner tries it there.

## Where it goes and how it is started (built with M02-T26)

- `extraResources` puts the folder beside the ASAR archive as `gdal/`, because the system cannot start a program from inside the archive.
- The packaging writes the SHA-256 of every file into `gdal-files.json` (`packages/tools/src/release/gdal-set.ts`), which lies inside the archive and so under its integrity check. Main compares the files with it before the first start in a session and starts nothing when one differs or an extra file is there. `libgeos_c` is the exception: a user may put their own in its place (LGPL-2.1 section 6), so another one is accepted.
- The application ships the licence texts, and the exact source of GEOS (`geos` in `sources.lock`) lies beside each download.
- Main starts a program by its full path, with no shell, an environment of our own and a time limit, as `packages/packs/src/gdal/process-runner.ts` does. It knows this set by its `data/` folder and sets `GDAL_DATA`, `GDAL_DRIVER_PATH=disable` and `GDAL_SKIP`; every GDAL gets `GDAL_VRT_ENABLE_PYTHON=NO` and no settings file, so that it loads neither a plugin nor a Python of the machine. These settings also override the build folder's `lib/gdalplugins` and `share/gdal`, whose names stand in the library as its defaults; `share/proj` stands there too, but PROJ has its data inside and reads no file.
- The builder's steps import nothing of `tools` but the runner, the kernels, `pmtiles/` and `hash/sha256-node.ts`, and the packages `pmtiles` and `zod`. `app` may not import `tools`, so T26 moves them to a package of their own that both import.

## Changing it

A new version of a source is an owner decision. Repeat section 4 of [the supply chain page](../../docs/security/supply-chain.md) for it, change its line in `sources.lock`, build both systems, compare the hash of the sample pack, and add the result to the audit file.
