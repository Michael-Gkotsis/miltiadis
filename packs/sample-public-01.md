# Data card: sample-public-01

The public sample pack: about 10 by 10 km of eastern Evia (Greece) across the 24° E meridian, where UTM zones 34 and 35 meet. How to build it from free public data, what it holds and what it must not be used for (M1 plan 14, task M01-T25).

The pack and its inputs are not committed. The repository holds this card, the build configuration [`sample-public-01.json`](sample-public-01.json) and the script that fetches the inputs, [`sample-public-01.fetch.py`](sample-public-01.fetch.py).

## The pack

This is the pack as built on 26 December 2026; the configuration keeps 23 December as its date. It holds no buildings that hide, no woods and no satellite land cover. The same area with all of them is `sample-public-02`, a row of [`areas.json`](areas.json): `bash packs/make.sh sample-public-02` ([below](#the-same-area-with-buildings-and-woods)).

| | |
|---|---|
| Extent | 38.485 to 38.575 north, 23.943 to 24.057 east (WGS 84) |
| Frame | UTM zone 34N, 756224 E 4263424 N, 10752 by 10752 m |
| Vertical datum | EGM2008 (EPSG:3855) |
| Built | 26 December 2026, pack builder 2, GDAL 3.13.4, PROJ 9.9.1 (`ci/gdal.lock`) |
| Content hash | `4667614e402770989c3d63da587c9fd30c782a03489e837b270352d52298bad3` |
| Inputs hash | `429af2dafff299adee1e3e5e2ed30ec9e4cae8ebdbed3930a771c26aac127ceb` |

| Layer | Zooms | Tiles | Bytes | Holds |
|---|---|---|---|---|
| basemap | 5 to 15 | 246 | 970749 | 2449 road parts, 249 buildings, 38 land cover areas, 108 streams and 2 river lines, 7 ponds and lakes, 17 settlements, 22 peaks |
| contours | 11 to 15 | 216 | 449618 | 20 m contours, 40 to 1120 m; index every 100 m |
| elevation | 5 to 11 | 9 | 348856 | display elevation, 35 to 1121 m in the frame |
| grid | native level 4 (16 m) of 6 | 6 | 698971 | heights for analysis, 35.25 to 1121.40 m, stated error 1.16 m (root mean square, from LE90 1.9 m) |

The area has no coast. Its settlements are villages and hamlets, among them Manikia, Makrychori, Tharounia, Panagia, Trachili and Vrysi.

## The same area with buildings and woods

`sample-public-02` is what a planner should open first: the same frame, heights and map features, with 3,245 buildings of OpenStreetMap and Microsoft and the trees of the canopy height map as blocks of estimated height, and the land cover of ESA WorldCover 2021. Its heights lie in cells of 4 m. Compared with the source at 154,649 places they differ by 0.03 m (root mean square), at most 1.17 m; those of the pack above, in cells of 16 m, by 0.7 m and at most 13.1 m.

Built on 26 December 2026 from Overture Maps release 2026-12-16.0: 12.3 MB, content hash `605cdf19d3da49ac45b9a2263f742173f3741f9c820e0988bbdb929b4055d50e`. The limits below hold for it too, but for the buildings, and the heights of its buildings and trees are estimates. The limits of the benchmarks were set with the plain pack, so that one stays as it is.

## Limits

- **The elevation is a surface model, not bare ground.** Its heights hold roofs, tree tops and other structures. A height, a slope or a sight line taken from it is that of the surface.
- Cells of about 30 m (24 by 31 m at the source). Narrow ridges, gullies, walls and road cuts are smoothed away or missing.
- Data of TanDEM-X, April 2011 to August 2014. The metadata of the two tiles states an absolute vertical accuracy of 1.9 m (N38 E023) and 1.7 m (N38 E024) at LE90, against ICESat points over each whole tile. Steep and wooded ground is worse than such a figure says. Against the 22 peak heights of OpenStreetMap in the pack, the highest cell within 72 m is from 5 m below to 12 m above, 2 m below in the middle; those heights are not a survey.
- **Buildings are those of OpenStreetMap only**: 262 of the 6,294 footprints that Overture holds around the area. The rest, from Microsoft's machine-read footprints, are left out, so most houses of most villages are missing.
- No peak here has a name in Latin letters. Settlements have one from OpenStreetMap's other names (`int_name` or `alt_name`), not from `name:en`, which they lack. `name_el` is empty: `name` is the Greek name.
- Ground outside the frame is drawn at 0 m, so hillshade shows a step at the edge of the frame.
- Military land use and features with military classes or tags are left out by the script. The area as fetched had none.
- Positions, shapes, names and road classes are only as good as OpenStreetMap on 4 December 2026 (place names: 9 November 2026). For demonstration; not for navigation.

## Sources and licences

### Elevation: Copernicus DEM GLO-30

Public bucket `copernicus-dem-30m` on AWS. Its licence (`INFO/eula_F.pdf` in each tile's folder, SHA-256 `32049914c37f14e7d53b48d13d74a49e77c030236e2acc7a0df426f9344feba2`) allows reproduction, distribution and modification free of charge. It asks for these texts, word for word.

For the data as modified here:

> produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved

With every distribution, in a licence or legal notice:

> The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30

It also forbids giving the impression that the programme or Airbus endorses the user, and binds whoever receives the data to the same duties.

### Map features: OpenStreetMap, from Overture Maps

Overture Maps release 2026-12-16.0, public bucket `overturemaps-us-west-2`. Only features whose source is OpenStreetMap are taken, under the Open Database License (ODbL 1.0). The release notes give the OpenStreetMap data as of 4 December 2026 for base, transportation and buildings, and 9 November 2026 for divisions (place names).

Attribution:

> © OpenStreetMap contributors, Overture Maps Foundation. Available under the Open Database License.

The pack's vector layers are a database derived from OpenStreetMap: whoever passes the pack on passes them on under the ODbL.

## Procedure

On a machine with a network, from a checkout. Python 3.13 and pyarrow 26.0.1 (Apache-2.0, the Apache Arrow project, no dependencies) go into a virtual environment outside the repository; neither is a dependency of the repository. The hash is that of the Linux x86_64 wheel.

```bash
python3 -m venv ~/sample-pack-venv
echo 'pyarrow==26.0.1 --hash=sha256:f71221bbc7707e3fad920d0478db9350791d4714ec445299ee0d56559fbc156c' > ~/sample-pack-venv/pyarrow.txt
~/sample-pack-venv/bin/pip install --require-hashes --only-binary=:all: --no-deps -r ~/sample-pack-venv/pyarrow.txt
~/sample-pack-venv/bin/python -I packs/sample-public-01.fetch.py out/sample-public-01-inputs

bash ci/gdal.sh install
pnpm tools pack build --config packs/sample-public-01.json --out out/sample-public-01.tpack --gdal-bin "$(bash ci/gdal.sh bin)"
pnpm tools pack verify out/sample-public-01.tpack
```

The fetch reads about 1 GB by ranges and takes a few minutes. The build takes about two minutes. It gives the content hash above; a second build gives the same bytes in every file but `build-report.json`.

**Overture keeps a release for 60 days at most.** After about mid February 2027 the objects below are gone. Keep the inputs folder to build this pack again. From a newer release the script gives other features: change `RELEASE`, build, and record the new dates and hashes here.

### Inputs of the build

| File in `out/sample-public-01-inputs/` | Bytes | SHA-256 |
|---|---|---|
| `Copernicus_DSM_COG_10_N38_00_E023_00_DEM.tif` | 32409679 | `c289c4a9b2c5c8b5b07e475129134bbb6b64b3ccb86d23eca3428b8e7f5bce28` |
| `Copernicus_DSM_COG_10_N38_00_E024_00_DEM.tif` | 8284092 | `bb70e5a17af9a114700b3d642ddd2ca589fb9c7f6b60e512d2225c9339ed0231` |
| `features.geojson` (4620 features, written by the script) | 32522863 | `753fef15cf04d9684e946192a6e3fa9ad5aa48f42b5e1eadd8d1de399d890f72` |

The two tiles are published at `https://copernicus-dem-30m.s3.amazonaws.com/<name without .tif>/<name>`.

### Overture objects the features come from

Under `https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/release/2026-12-16.0/`. The script writes their ETags to `objects.json`.

| Object | Bytes | Rows used | SHA-256 |
|---|---|---|---|
| `theme=base/type=land/part-00033-45a09dc9-0d1e-52eb-a307-74f2f9ef67be-c000.zstd.parquet` | 663386162 | 77 | `2b76cd35127b06db873330f0e70d5603efaa0585eeb82fc423d50954c52b6c38` |
| `theme=base/type=land/part-00035-2c3b94c4-d22b-5ab5-920a-243dbe47e5c1-c000.zstd.parquet` | 446953398 | 1 | `99e9c3cf3f3c1bef4861c60599e6c938ab84a2247c6ce9169683feea94eada16` |
| `theme=base/type=land_use/part-00016-d6a2d843-8873-5f43-b3dd-01a231997bc0-c000.zstd.parquet` | 628790627 | 67 | `206f620c4c8b098fd19de78fa0571729210f83f0291d46ad2c2b60e40cea1ad6` |
| `theme=base/type=water/part-00025-744a2d51-be6b-5ddc-9930-d074704bba56-c000.zstd.parquet` | 1219356459 | 150 | `4c7cb6ffec32bd4ee678879a35235bd279169a9edc63fc498e5ee680000cce3a` |
| `theme=transportation/type=segment/part-00072-842245e2-9e4c-5916-8730-8e5a5401045c-c000.zstd.parquet` | 624328940 | 3980 | `406708cf5048af466314bbe09db94aeff46f2dd3de57459a7d9d41e9fed38a77` |
| `theme=buildings/type=building/part-00208-8a827f57-3ecc-5a1e-96d0-9b37f469599b-c000.zstd.parquet` | 553714343 | 6294 | `e2a014e6541350d6c3aa25c91579c0d09739d662e3a8576d33a09a6507f34d64` |
| `theme=divisions/type=division/part-00000-bae4b817-420b-5b7b-9954-a59edf2cdea3-c000.zstd.parquet` | 585652094 | 27 | `76aa551488ef9e04b932d1c749ea2096dc47a280baab727be394a168a5314b4b` |
