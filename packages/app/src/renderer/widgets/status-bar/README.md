# widgets/status-bar

The 28 px bar across the foot of a workspace (M1 plan 8): the MGRS reference under the pointer with
the name of its system (a press opens go-to), elevation and slope (dashes until M2), the scale, the
north that bearings count from (a press changes it), the offline note, the fictional-terrain note
and the pack's attribution line.

The reference is written straight into its element, at most once a frame and only when the pointer or
the view changed (`MapPointer.onChange`). With the pointer off the map it is the centre of the view.
The scale is that of a CSS pixel of 1/96 inch, as of the end of the last movement.

## Public interface
`StatusBar({ map, packs, api })`.

## Must not import
`pages`, `app`, another widget; MapLibre.
