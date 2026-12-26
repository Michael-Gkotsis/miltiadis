# Format: terrain pack folder and hashes (version 1)

What a `.tpack` folder holds and how its hashes are computed, so that a pack can be checked without the
builder. The fields of `manifest.json` are in [the manifest page](terrain-pack-manifest-v1.md) ([version 2](terrain-pack-manifest-v2.md) adds the analysis grid, [version 3](terrain-pack-manifest-v3.md) the kept files and the measured difference, [version 4](terrain-pack-manifest-v4.md) what is estimated); the code is
`packages/packs/src/`.

## The folder

| File | Holds |
|---|---|
| `manifest.json` | Kind `terrain-pack`, schema 4 (older packs have 1 to 3). Written last: a folder without it is an unfinished build |
| `basemap.pmtiles` | Vector tiles (MVT, gzip), zooms 5 to 15 (8 to 15 in packs built before 26 December 2026, and in those joined from them), written by GDAL |
| `contours.pmtiles` | Vector tiles, zooms 11 to 15, written by GDAL; absent when the ground gives no contour |
| `elevation.pmtiles` | Display elevation: 512-pixel PNG tiles, Terrarium, zooms 5 (8 in older packs) to the source's own, 8 at least |
| `surface.pmtiles` | Optional, from version 3: the same with trees and buildings, to which the map in 3D raises the ground |
| `objects.pmtiles` | Optional, from version 4: buildings and woods of estimated height as blocks for the map in 3D |
| `imagery.pmtiles` | Optional: 256-pixel PNG, WebP or JPEG tiles |
| `grid/<layer>.tgs` | Optional: the heights that analysis reads, and the surface, trees and land cover on the same cells ([grid store](grid-store-v1.md)) |
| `originals/<number>/<file>` | Optional: the files that the pack was made of, byte for byte; files that belong together share a number |
| `datacard.md` | Generated from the manifest: sources, licences, dates, datum |
| `licences/<source id>.txt` | Title, licence and notice of each source (`elevation-1`, …, `vector`, `imagery`, `dsm`, `canopy`, `landcover`) |
| `build-report.json` | Builder and tool versions, hashes, step times. Under no hash |

A pack is a folder; the application unpacks a zipped one first. Every archive is PMTiles version 3 in Web Mercator. The UTM
frame in the manifest does not shape the tiles. A file of a layer is a flat name in the folder.

The JSON files are UTF-8 with sorted keys, two spaces and one final newline (`stable-json.ts`).

## Display elevation

For a height `h` in metres, with `demStepInv` (64 unless the configuration says otherwise):

```
q = round(h * demStepInv)
t = q * (256 / demStepInv) + 8388608
R = t >> 16;  G = (t >> 8) & 255;  B = t & 255      // h = R * 256 + G + B / 256 - 32768
```

Holes in the heights are filled from within 100 cells of their edge. Ground that opens to the edge of the pack, or
that is too wide to be filled whole, is filled for 4 cells only; what is left, and the ground outside
the frame, is drawn at the lowest height of the pack, or at 0 m around a pack without such cells. `noDataFilled` is true when the frame had such a cell. **No number is read from
this archive.**

## Hashes

All are SHA-256 in lower-case hexadecimal. "Canonical JSON" is JSON without spaces, the keys of every
object in code-unit order.

**`layers[].fileSha256`**: the bytes of the archive file.

**`layers[].contentHash`**: this stream, over every tile the archive addresses, in ascending PMTiles tile
id. A tile that several ids share is hashed once for each.

| Bytes | Content |
|---|---|
| 4 | ASCII `TPL1` |
| 1 + n | Length of the layer key, then the key in ASCII |
| per tile: 8 | Tile id, `u64` little-endian |
| per tile: 4 | Payload length, `u32` little-endian |
| per tile: n | Payload, as below |

| Layer | Payload |
|---|---|
| `basemap`, `contours`, `objects` | The tile after gunzip |
| `elevation`, `surface` | The decoded pixels, 3 bytes each (R, G, B), row after row |
| `imagery` | The stored bytes |

Decoded payloads keep the hash independent of the deflate of a system and of the directory layout.

**`contentHash`** of the pack: the canonical JSON of
`{"frame": …, "layers": [{"contentHash", "key", "maxZoom", "minZoom"}, …], "schemaVersion": 1}`, the layers
sorted by key. Name, description, dates and the magnetic block are outside it. The application mounts a
pack under the first 16 digits.

With an analysis grid the object also has `"analysisGrid": {"classes": [{"code", "key"}, …], "frameHash": …,
"layers": [{"contentHash", "key", "verticalErrorMm"}, …]}`, the classes in the order of the manifest and the
layers sorted by key. A pack without one has the hash that it had in version 1 of the manifest, so the
`schemaVersion` inside stays 1. Where the grid has estimated buildings and woods, its object also has
`"objects"`, as the manifest gives it.

**`inputsHash`**: the canonical JSON of `{"config", "builder", "gdal", "proj"}`. `config` is the
[build configuration](pack-build-config-v1.md) as read, with each input `path` replaced by the SHA-256 of
that input's files: the named file first, then, in path order, the files GDAL read beside it (for a
shapefile, its `.cpg`, `.dbf`, `.prj` and `.shx`).

**`originals[].sha256`**: the bytes of the kept file. **`sources[].fileSha256`**: that of the only file of the
source; for several, the SHA-256 of their values as text, one after another in the order of the list. The kept files are outside
`contentHash` and `inputsHash`, so the same pack with and without them has the same hashes.

## Checking a pack

`pnpm tools pack verify <pack>` parses the manifest, reads every tile with the `pmtiles` reader, compares
bytes, hashes, zooms, tile counts, encodings and vector layer names with the archives, computes the pack's
`contentHash` again, decodes every tile of the grid files, compares its range and the content hash, reads every kept file and compares its size and hash, and warns of a tile above 500,000 bytes. It cannot compute `inputsHash` without the
inputs.

The same inputs, builder, GDAL and PROJ give the same bytes in every file but `build-report.json`. A change
of the stream above takes a new tag in place of `TPL1`.
