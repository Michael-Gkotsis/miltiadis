# The GDAL that ships in the application

`build.sh` builds it from source, on Linux, for Linux and for Windows x64 (M02-T27; [ADR-0057](../../docs/decisions/0057-map-packs-in-the-application.md)). Our own builds of packs keep the larger set of `ci/gdal.lock`.

```bash
bash ci/gdal-app/build.sh linux     # about 14 minutes on 4 cores; the folder is the last line
bash ci/gdal-app/build.sh windows   # longer; most of it is GDAL itself
```

A finished set is kept under a key of the files in this folder, so a second call only prints its place.

## What is in it

| File | Holds |
|---|---|
| `gdalinfo`, `ogrinfo`, `gdalwarp`, `gdal_contour`, `ogr2ogr`, `gdal` | The programs that the pack builder starts |
| `libgdal` | GDAL 3.13.4 with PROJ, SQLite, Expat, WebP, zlib, libpng, libjpeg-turbo, LERC, json-c and the C++ runtime inside, and all data files embedded |
| `libgeos_c` | GEOS, alone in its file, so that a user can replace it (LGPL-2.1); it shows only its C functions |
| `licences/` | The licence texts of everything above |

Only the drivers that the builder uses are built. There is no network code: neither library asks the system for a socket. Linux needs glibc 2.35 or later (Ubuntu 22.04), Windows needs nothing but the system.

| | Linux | Windows |
|---|---|---|
| Unpacked | 40 MB | 38 MB |
| As a part of an installer (xz) | 9.6 MB | 9.2 MB |

**Not in it:** JPEG 2000 (`.jp2`, the format of Sentinel-2 pictures), because OpenJPEG has open security findings; ECW and MrSID, which are not free; HDF, NetCDF and PDF.

## How it is checked

The sample pack (`packs/sample-public-01.json`, without its analysis grid) has the same content hash from the full GDAL, from the Linux set and from the Windows set: `a32700d57c3a2e31b068ac7fe374e225822d27c8cb2bc685944805738ddaea32`. The Windows set ran under Wine with a Greek folder name; it has not run on a real Windows yet.

## Where it goes and how it is started (built with M02-T26)

- `extraResources` puts the folder beside the ASAR archive as `gdal/`, because the system cannot start a program from inside the archive.
- The packaging writes the SHA-256 of every file into the build manifest, which lies inside the archive and so under its integrity check. Main compares the files with it before the first start in a session and starts nothing when one differs or an extra file is there.
- Main starts a program by its full path, with no shell, an environment of our own and a time limit, as `packages/tools/src/pack/gdal/process-runner.ts` does. For this set the environment also has `GDAL_DATA` set to its `data/`, `GDAL_DRIVER_PATH=disable` and `GDAL_VRT_ENABLE_PYTHON=NO`, so that GDAL loads neither a plugin nor a Python of the machine.
- The builder's steps import nothing of `tools` but the runner and the kernels. `app` may not import `tools`, so T26 moves them to a package of their own that both import.

## Changing it

A new version of a source is an owner decision. Repeat section 4 of [the supply chain page](../../docs/security/supply-chain.md) for it, change its line in `sources.lock`, build both systems, compare the hash of the sample pack, and add the result to the audit file.
