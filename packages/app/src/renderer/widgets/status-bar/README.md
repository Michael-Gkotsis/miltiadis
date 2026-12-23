# widgets/status-bar

The 28 px bar across the foot of a workspace (M1 plan 8). It is empty so far; M01-T18 puts the MGRS
readout, go-to, the scale and the pack's line in it.

## Public interface
`StatusBar({ map, packs, api })`.

## Must not import
`pages`, `app`, another widget; MapLibre.
