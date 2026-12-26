# Accuracy: the application's figures against other programs

`answers.ts` asks the application about random places of a terrain pack and writes the answers to a file. `check.py` works the same figures out again and prints how far apart the two are. It shares no code with the application and never opens the pack: heights come from the original height files, coordinates, lengths, bearings and areas from PROJ and GeographicLib. The results and what they mean are in [`docs/progress/M2-accuracy.md`](../../../../docs/progress/M2-accuracy.md).

## Running it

```
pnpm tools accuracy:answers <pack> --out answers.json [--seed 1] [--bare]
gdalbuildvrt heights.vrt <the height files that the pack was made from>
python packages/tools/src/accuracy/check.py answers.json heights.vrt heights.raw
```

`check.py` needs `gdalinfo` and `gdal_translate` on the path (`bash ci/gdal.sh bin` prints their folder), and Python with `numpy` 2.3.5, `pyproj` 3.8.0 and `geographiclib` 2.1 from PyPI. Install these into an environment of their own; they are no dependency of the repository. The height files are in degrees on WGS 84, as Copernicus publishes them, or in metres of UTM, as a drone survey has them, and the pack lies north of the equator. Greek Grid is left out where it does not reach; ED50 is checked with the transformation for Greece.

For a pack with trees and buildings, name the file with them last: `check.py answers.json ground.tif heights.raw surface.tif`. Sight lines are then held against it, and both ends stand on the ground. A pack whose buildings and trees have estimated heights has no such file: ask it with `--bare`, so that only the ground hides.

It is not a part of `pnpm check`, which needs neither a real pack nor a network. Run it after a change to the pack builder, a kernel, the terrain service or the geodesy, and at the end of a milestone. Another `--seed` asks about other places.

## A saved picture of the map

`check_picture.py` checks places, grid lines with their values, the scale bar and the north arrow in a picture that the application saved. Draw some straight lines that lie whole in the view, save "Drawings as GeoJSON" and then the map as SVG and as "PNG, clear", all from the same view, seen from straight above:

```
python packages/tools/src/accuracy/check_picture.py map.svg drawings.geojson [map-clear.png]
```

The PNG needs `ffmpeg` and `ffprobe` on the path.

## A printed map

`check_print.py` checks places, grid lines, lengths, the scale bar and the ruler line of a PDF that the application saved. Bring in a GeoJSON file with one line of any corners as its first feature, choose the system, fit the sheet to the drawing and save the PDF:

```
python packages/tools/src/accuracy/check_print.py map.pdf line.geojson wgs84|ed50|tm87 <UTM zone> [page]
```

It needs `pdftocairo` and `pdftotext` (poppler) on the path.
