# entities/height-origin

What heights count from where they are read: sea level, a spot picked in the menu of the map, or a height
that was typed (M2 plan, T36). It changes words only, never a calculation, and lasts until the application
is closed: a height that counts from a spot of yesterday would be taken for an elevation.

## Public interface
- `heightOriginOf(settings)`: the one choice of a window; `pick` measures a place and counts from it.
- `useHeights(settings)`: how a height reads, short ("+118 m") and with its elevation.
- `heightsOf(state, t, locale)`: the same words without React, for what is drawn on the map.
- `OriginChoice`: the choice, for a popover. `OriginMark`: the spot on the map.
- The texts are the namespace `height-origin`.

## Must not import
`features`, `widgets`, `pages`, `app`, another entity; MapLibre.
