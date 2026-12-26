# If a file is refused

The list says why a file cannot be used. Your other files are not affected.

## It cannot be read {#unreadable}

The format is one that the application does not know, or the file is damaged.

1. Look for it under [what cannot be read](#pack-files/not-read).
2. Open it in a map program, such as QGIS, and save it as GeoTIFF for grids or GeoPackage for shapes.
3. If no program opens it, get the file again: the copy may be cut short.

## It does not say its coordinate system {#no-position}

The coordinates are there, but not the system that they belong to. Such a file stands under {{new-pack:files.asking}}.

1. Press {{new-pack:systems.choose}} beside the file.
2. Choose the system. If it is not in the list, choose {{new-pack:systems.other}}, type its EPSG number, and press {{new-pack:systems.use}}.

Or add the `.prj` file with the same name, and drop both together.

If the window goes on asking, the system does not fit the numbers: large numbers are metres, numbers up to 180 are degrees.

**You do not know the system:** ask whoever made the file. Do not guess. A wrong system puts everything somewhere else, sometimes only 200 m away, where nobody notices.

## It has no place on the earth {#no-place}

**Photographs from a drone** are refused for this reason too, although each holds the position of the drone. [Make heights and a picture of them](#drone) first.

A plain photograph or a scan has no coordinates at all. Look for its world file, such as `.jgw` or `.tfw`, and drop both together. If there is none, place the picture in a map program, such as QGIS, and save it as GeoTIFF.

## Nothing says which are roads, water or buildings {#unknown-features}

1. Press {{new-pack:shapes.choose}} beside the file.
2. Choose what its shapes are.

The answer counts for the whole file, and a [drawing](#pack-files/cad) asks for each of its layers. If another file holds several kinds, split it into one file for each kind, or name its layers after what they hold. More about this: [your own shapes](#pack-files/own).

## There is nothing in it {#empty}

The file has no shapes that can be read. A table says this too when the application does not know the names of its columns for the coordinates: call them `longitude` and `latitude`, or `x` and `y`. If the file should have shapes, look at it there: often the export was made for another area.

## Heights are taken for a picture {#as-picture}

The heights were painted: the file holds colours, or greys from 0 to 255. Export the heights again as numbers, in a GeoTIFF with 16-bit or 32-bit values.

## No map can be made of it {#no-map}

The files of a survey program often hold more than a map needs: 3D models, films, working files, or the same points a second time. That is no error, and there is nothing to do.

## Its name says something other than heights {#other-values}

Names such as `ndvi` stand for plants, warmth or brightness. If the file does hold heights, give it another name and add it again.

## The picture is stored in one piece {#one-piece}

A very large picture has to be stored in tiles or strips. Open it in QGIS and save it as GeoTIFF.

## It is a finished pack {#finished}

There is nothing to make. Close the window and [open the pack](#first-steps/open).

## The build stops {#build}

| The window says | What to do |
|---|---|
| {{new-pack:area.tooLarge}} | Pull the corners in. Even [in several packs](#pack/large) this area is too large, or it reaches too far north or south |
| {{new-pack:failed.busy}} | Wait until the other pack is made or joined. One is built at a time |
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
