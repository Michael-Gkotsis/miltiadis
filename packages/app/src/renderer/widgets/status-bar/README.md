# widgets/status-bar

The 28 px bar across the foot of a workspace (M1 plan 8): the reference under the pointer (a press
opens go-to), the name of its coordinate reference system beside it (a press changes it: WGS 84
MGRS, ED50 MGRS or Greek Grid TM87), the height of the
ground and the class of its slope (dashes where the pack has no heights), the scale, the north that
bearings count from (a press changes it), the offline note, the fictional-terrain note, the pack that is
worked in while others are drawn beside it, and the attribution of all packs on the map. Where the chosen system has no reference, the readout says why in words.

Go-to reads grid references and coordinates in the chosen system, and latitude and longitude always
on WGS 84.

The reference is written straight into its element, at most once a frame and only when the pointer or
the view changed (`MapPointer.onChange`). With the pointer off the map it is the centre of the view.
The scale is that of a CSS pixel of 1/96 inch, as of the end of the last movement.

Height and slope belong to the same place as the reference. They come from the terrain workers: one
question is under way at a time, and the next one asks for the newest place. The slope is the class of
the cell, such as 4–6°, out of a tile that stays until the pointer leaves it. A press on the height says
what heights count from (`OriginChoice` of `entities/height-origin`); from another origin than sea level the
elevation stands beside the height.

## Public interface

`StatusBar({ map, packs, terrain, api })`.

## Must not import

`pages`, `app`, another widget; MapLibre.
