# If a file is refused

The list says why a file cannot be used. Your other files are not affected.

## It cannot be read {#unreadable}

The format is one that the application does not know, or the file is damaged.

1. Look for it under [what cannot be read](#pack-files/not-read).
2. Open it in a map program, such as QGIS, and save it as GeoTIFF for grids or GeoPackage for shapes.
3. If no program opens it, get the file again: the copy may be cut short.

## It does not say where on the earth it lies {#no-position}

The coordinates are there, but not the system that they belong to.

- **Shapefile:** add the `.prj` file with the same name. If you have all parts, drop them together or as one zip.
- **ASCII or ESRI grid** (`.asc`, `.bil`): add a `.prj` file with the same name.
- **Any other file**, such as a picture with a world file, points of heights as text, or a CAD drawing: a `.prj` beside it does not help. In a map program, assign the coordinate system to the file, and save it as GeoTIFF or GeoPackage.
- **You do not know the system:** ask whoever made the file.

Do not guess. A wrong system puts everything somewhere else, sometimes only 200 m away, where nobody notices.

## Nothing says which are roads, water or buildings {#unknown-features}

The file holds shapes that the application cannot name.

1. Split it into one file for each kind, if it holds several.
2. Name each file after what it holds, such as `roads.gpkg` or `buildings.gpkg`.
3. Drop them again.

More about this: [your own shapes](#pack-files/own).

## There is nothing in it {#empty}

The file has no shapes that can be read. A table with columns for the coordinates says this too: make points from it in a map program. If the file should have shapes, look at it there: often the export was made for another area.

## Heights are taken for a picture {#as-picture}

The heights were painted: the file holds colours, or greys from 0 to 255. Export the heights again as numbers, in a GeoTIFF with 16-bit or 32-bit values.

## It is a finished pack {#finished}

There is nothing to make. Close the window and [open the pack](#first-steps/open).

## The build stops {#build}

| The window says | What to do |
|---|---|
| {{new-pack:area.tooLarge}} | Pull the corners in, or make two packs |
| {{new-pack:failed.noHeights}} | Move the area over the shaded part of the picture |
| {{new-pack:failed.noSpaceShort}} | Free some space, or choose another folder. Building needs several times the size of the pack |
| {{new-pack:failed.failed}} | Open {{new-pack:failed.details}}. Then try again with one file at a time to find the one that fails |
| {{new-pack:failed.toolsMissing}} | Install the application again |

Your files and answers are kept. Press {{new-pack:failed.retry}} when the cause is gone.

## The heights look wrong {#look-wrong}

| What you see | Why |
|---|---|
| All heights are off by the same amount | [Measured from something else](#heights/measured-from) |
| Heights are about three times too large | The file is in feet and does not say so. Convert it to metres |
| Flat ground at 0 m in the hills | Holes in the data were saved as 0. Export again with "no data" for the holes |
| Stairs on every slope | Heights were rounded to whole metres. Get the file with decimals |
