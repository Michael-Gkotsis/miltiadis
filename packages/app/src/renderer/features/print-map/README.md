# features/print-map

The printed map, true to scale, on A4 and A3 ([design](../../../../../../docs/plans/map-print.md);
ADR-0082, ADR-0083). The sheets are divided by `@miltiadis/domain` (`print/sheet-layout.ts`); main lays the
pages out and makes the PDF.

- `lib/sheet-picture.ts`: the view and size of the map pictures of a sheet, so that each place lies where the
  grid puts it. A small scale takes several pictures.
- `lib/sheet-page.ts`: a page as one SVG: a sheet, or the overview of all sheets.
- `lib/sheet-foot.ts`: scale bar, ruler, norths, signs, facts and credits below the map.
- `lib/printed-map.ts`: what all pages of a map share; `lib/paper.ts`: letters, lines and fitting a text to its
  room; `lib/magnetic-north.ts`: the angles between the three norths.

- `lib/color-key.ts`: the key to the colours of a calculation; `lib/lifted-pictures.ts`: small pictures of
  the drawings, sent beside the page.
- `lib/print-plan.ts`: the sheets that the settings ask for, moving them and fitting them to places;
  `lib/preview-fit.ts`: a page or the ground of all sheets in the room of the window.
- `model/print-pages.ts`: a page with its map and drawings; `model/print-session.ts`: the window's state and
  the one job, which has the packs of all sheets drawn, or page by page where they are too many; `model/print-part.ts`: `print.json` of a project.
- `ui/`: the window (`print-window.tsx`), its choices, the preview and the entry of the Export menu.

## Must not import

`widgets`, `pages`, `app`, another feature; MapLibre.
