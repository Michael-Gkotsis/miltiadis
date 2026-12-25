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

Not built yet: drawing the pictures, the drawings on the sheet, and the print window (M02-T141, T142, T144).

## Must not import
`widgets`, `pages`, `app`, another feature; MapLibre.
