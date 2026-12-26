# features/studio

Pictures and videos of the map (M2 plan 1.11; ADR-0080): a picture of what the map shows, from the "Export"
menu, and the studio, in which everything that is drawn appears, changes and leaves over time.

## The studio

- `model/studio-part.ts`: the videos as the part `studio.json` of the project; `model/videos.ts`: the one way to
  change them. `lib/new-steps.ts` has the first steps of a thing and "Make from all drawings",
  `lib/step-edits.ts` the changes in time, `lib/followers.ts` the views that go along with a line.
- `model/studio.ts`: which video, step and moment are shown, and playing; `model/step-changes.ts`: what is done
  to the chosen step and to the view. The studio says the moment on `momentOnMapOf`
  (`entities/moment`); what paints the map follows that.
- `ui/`: the parts of the page `pages/studio`. The stage always has the size `STAGE` and is scaled as a
  whole, so that it shows just what is saved. What needs the time reads it alone (`use-studio.ts`), so
  playing draws no list again.

## What is saved

- `model/saving.ts`: the state of the window "Save"; one file at a time. Only "Stop" ends a save that runs.
- `model/frames.ts`: one frame of a video at its full size; `model/film.ts` writes them as a video,
  `model/step-pictures.ts` as numbered pictures in a ZIP file (`lib/stored-zip.ts`).
- `model/take-picture.ts`: one picture as PNG or SVG; `model/pictures.ts`: the state of the window for it.
- What is worked out for a view alone, such as slopes, is held for all views of the video while it plays or is
  saved (`Scene.hold`, `viewsOf`), and what belongs to one moment is waited for by its frame (`Scene.ready`).
- `lib/frame-marks.ts`: the words, the title, the marking, the scale, north and the credits as plain data, in
  units of the frame (`lib/mark.ts`); `lib/chart-marks.ts`: the height profile beside the map;
  `lib/draw-marks.ts` draws them on a canvas or writes them as SVG. The credits cannot be left out.

What is drawn, the profile beside the map, the layers of the map, the grid and whose data it is are given by `app` (`Scene`, `things`,
`layers`, `marksOf`).

## Public interface

`createPictures(deps)`, `SavePicture`, `usePictureItem`; `createStudio(deps)`, `createSaving(deps)`,
`marksOfVideos`, `STUDIO_PART`, and the parts of the page: `StudioBar`, `ThingsList`, `Stage`, `StepCard`,
`PlayBar`, `TimeLine`, `StartVideo`, `SaveWindow`, `KeysHelp`, `useVideo`, `useStudioKeys`.

## Must not import

`pages`, `widgets`, `app`, another feature; MapLibre.
