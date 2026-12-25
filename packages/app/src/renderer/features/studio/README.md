# features/studio

Pictures and videos of the map (M2 plan 1.11; ADR-0080). Today: a picture of what the map shows, as PNG or
SVG, from the "Export" menu.

- `model/pictures.ts`: the state of the window for a picture; one at a time, and closing it stops the work.
- `model/take-picture.ts`: map, drawings and marks put together as one file. The picture holds all that the
  window shows, and more at two of its sides where the shapes differ.
- `lib/frame-marks.ts`: the title, the marking, the scale, north and the credits as plain data, in units of
  the frame; `lib/draw-marks.ts` draws them on a canvas or writes them as SVG. The credits cannot be left out.
- `model/studio-part.ts`: the videos as the part `studio.json` of the project; `model/videos.ts`: the one way to
  change them, and "Make from all drawings". Not on the page yet.
- `ui/save-picture.tsx`: the window; `ui/use-picture-item.ts`: its entry in the menu.

The grid for the picture is given by `widgets/map-canvas` (`gridForPicture`), through `app`.

## Public interface
`createPictures(deps)`, `STUDIO_PART`, `SavePicture`, `usePictureItem`.

## Must not import
`pages`, `widgets`, `app`, another feature; MapLibre.
