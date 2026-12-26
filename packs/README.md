# Terrain packs from public data

One command makes a pack of any area up to 100 by 100 km: Copernicus GLO-30 elevation, OpenStreetMap features, building outlines of Microsoft, ESA WorldCover land cover and the canopy height map of Meta and WRI, built, zipped and checked.

```bash
bash ci/workspace.sh                                   # once on a new machine; Python 3.13 must be there
bash packs/make.sh --list
bash packs/make.sh --to <folder> test-pindus test-athens
```

The head of [`make.sh`](make.sh) lists its options. Each zip unpacks to one `.tpack` folder. Put the folders side by side in one library folder, add that folder once under **Open…** in the application, and every pack in it is offered there.

`bash packs/look.sh --out <folder> <zip>...` opens finished packs one after the other in the end-to-end build and takes a picture of the whole map and a close one of each.

## A new area

Add a row to [`areas.json`](areas.json), or to a file of your own given with `--areas`:

```json
"test-pindus": {
  "zone": 34,
  "box": [20.62, 39.86, 21.06, 40.18],
  "name": "Test: northern Pindus",
  "about": "About 35 by 35 km of the northern Pindus (Greece). High mountains."
}
```

- The key is the pack's identifier and the name of its folder: lower case, digits and hyphens.
- `box` is west, south, east, north in degrees (WGS 84). `zone` is the UTM zone; leave it out for that of the centre.
- `quality` is `exact` or `smaller`; without it a pack is smaller. An exact pack of these 30 m heights has cells of 4 m in place of 16 m and is about four times larger.
- `photo` lays an aerial or satellite picture under the map: `files` (absolute paths, a later one on top), `title`, `licence`, `attribution` and `about`. `heights` takes files of heights in place of the Copernicus tiles, with the same fields and `verticalDatum` (such as `EPSG:3855`) and `verticalErrorMm`. Use only files whose licence allows it.
- `about` opens the description that the application shows. The sources and limits are added to it.

- `isOverview: true` makes an overview: a coarse map of a whole country or region, without a limit of 100 km and without `zone`. It holds water, main roads, towns and heights up to zoom 8, and lies under and between the packs. Nothing can be calculated in it. All of Greece is about 20 MB. Its heights are the Copernicus tiles of 90 m.

After a change of a row whose zip exists, build it with `--again`.

The repository is public. An area that says something about real plans or units stays in a file outside it.

## What to know

- **At most 100 km a side.** The frame is turned against the parallels and rounded outward, so ask for about 94 km. `make.sh` checks this before it downloads. Cover more ground with several packs that overlap.
- The elevation is a surface model of 30 m cells: roofs and tree tops, not bare ground. Ground that no tile covers, such as open sea, has no data and is drawn at 0 m.
- The land cover is that of 2021, seen by satellites in cells of 10 m and kept in the cells of the heights. The application asks it for the kind of ground only where OpenStreetMap says nothing.
- Buildings are those of OpenStreetMap and the outlines that Microsoft found in pictures. Military features are left out.
- Buildings and trees stand as blocks of estimated height ([how](../docs/design/buildings-and-woods.md)): the height in the map data, 3 m for each floor, or 8 m; trees from the canopy height map of Meta and WRI (CC BY 4.0). The heights then lie in cells of 4 m, or 8 m above 50 by 50 km, so the pack is larger and a viewshed takes longer. `"objects": false` in the row leaves them out.
- The fetch is slow because of the network. One call for several areas reads the shared blocks once. `WORKERS=4` lowers its memory.
- Overture deletes a release after 60 days at most. An area fetched after that takes the newest one, and its data card names it. Keep the data folder: an area that is in it is built from the same data again, unless its box or the fetch scripts changed.
- Roads and places start at a zoom for each class, which the build configuration cannot say; [`large-areas.ts`](../packages/packs/src/large-areas.ts) explains how.

## The other files

`sample-public-02` in `areas.json` is the public sample pack with buildings, woods and land cover. `sample-public-01.*` is the plain one of the same area, on which the benchmarks were set: its [data card and procedure](sample-public-01.md), its configuration, from which every area takes its layers and licence texts, and its fetch script, whose rules `fetch_areas.py` uses. The builder is described in [its README](../packages/tools/src/pack/README.md).
