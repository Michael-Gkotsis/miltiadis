# Data card: Fixture tiny (fictional)

**Fictional terrain.** Every height, road, building and name in this pack is made up.

Synthetic terrain for tests: a plane, two hills, a lake, roads and places that do not exist.

## The pack

- Identifier: `fixture-tiny`
- Content hash: `3551759407f55130593e62a48755e33443e1fc01c49a1dc202db595f6ab3a2e3`
- Built on 2026-12-23 by pack builder 2, GDAL 3.13.4, PROJ 9.9.1
- Smaller: heights and pictures are brought to fewer cells to save space
- Original files in the pack: none
- Licence: CC0-1.0
- Attribution: Fictional data made by Miltiadis.

## Position and datum

- Working grid: UTM zone 34N on WGS 84, south-west corner 761344 E 4208128 N, 4096 by 4096 m
- Box in WGS 84: 37.98200 to 38.02005 north, 23.97567 to 24.02376 east
- Vertical datum: EPSG:3855
- Largest grid scale error: 468 ppm
- Magnetic declination at the centre: 5.192 degrees east on 2026-12-23, changing 0.055 degrees a year (WMM2025, valid to 2029-12-31)

## Layers

| Layer | Encoding | Zooms | Tiles | Bytes | Source cell |
| --- | --- | --- | --- | --- | --- |
| basemap | mvt | 5 to 15 | 51 | 24556 | - |
| contours | mvt | 11 to 15 | 44 | 106929 | - |
| elevation | terrarium-png | 5 to 14 | 26 | 613465 | 2.00 m |

## Heights for analysis

| Layer | Cell | Levels from | Bytes | Cells cut to 63.5 m |
| --- | --- | --- | --- | --- |
| elevation | 2 m | 2 | 795828 | 0 |

Stated vertical error: 0.1 m root mean square (declared-by-user).

Difference between the heights of the pack and those of its files, at every cell of the files:

| File | Root mean square | 95 of 100 within | Largest | Places |
| --- | --- | --- | --- | --- |
| Synthetic surface | 0.003 m | 0.005 m | 0.005 m | 4194304 |

## Sources

| Source | Use | Licence | Attribution | Obtained | SHA-256 |
| --- | --- | --- | --- | --- | --- |
| Synthetic surface | elevation | CC0-1.0 | Fictional data made by Miltiadis. | - | e1f8d3a0997edb3257a621c7700e6c06a15c9e73b28762a71fe7c69b04048fbd |
| Synthetic features | vector | CC0-1.0 | Fictional data made by Miltiadis. | - | 52bfa3106bff38db9f9b78e1a4ad30578a545e823d1a871bad514514ff09f9bd |

## Known limits

- The display elevation is a picture for hillshade. No height, slope or sight line is read from it.
- Every cell of the frame had elevation data.
- Ground outside the frame is drawn at 0 m.
- Positions, shapes and names are only as good as the sources.
