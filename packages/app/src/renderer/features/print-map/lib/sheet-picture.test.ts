import {
  geodeticFromGrid,
  gridFromGeodetic,
  PRINT_SCALES,
  sheetFormat,
  sheetGrid,
  sheetsOf,
  type PrintScale,
  type SheetGridId,
  type UtmZone,
} from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { sheetPictures, type SheetPicture } from './sheet-picture.ts';

const TOLERANCE_UM = 500;

/** Where MapLibre draws a place, on the paper: Web Mercator around the view, turned, then laid into its place. */
function onPaper(
  { view, widthPx, heightPx, place }: SheetPicture,
  pixelRatio: number,
  [latDeg, lonDeg]: readonly [number, number],
): { readonly xUm: number; readonly yUm: number } {
  const sizePx = 512 * 2 ** view.zoom;
  const y = (lat: number): number =>
    (sizePx / (2 * Math.PI)) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  const dx = ((lonDeg - view.center.lonDeg) / 360) * sizePx;
  const dy = y(latDeg) - y(view.center.latDeg);
  const turn = (view.bearingDeg * Math.PI) / 180;
  const right = (dx * Math.cos(turn) - dy * Math.sin(turn)) * pixelRatio;
  const up = (dx * Math.sin(turn) + dy * Math.cos(turn)) * pixelRatio;
  return {
    xUm: place.xUm + (0.5 + right / widthPx) * place.widthUm,
    yUm: place.yUm + (0.5 - up / heightPx) * place.heightUm,
  };
}

/** The farthest that a place of an A3 sheet lies from where the grid puts it, and the pictures it took. */
function worst(id: SheetGridId, zone: UtmZone | null, scale: PrintScale, lat: number, lon: number) {
  const grid = sheetGrid(id, zone);
  const middle = new Float64Array(2);
  gridFromGeodetic(grid, lat, lon, middle);
  const format = sheetFormat('a3', 'wide');
  const [sheet] = sheetsOf(
    { format, scale, across: 1, down: 1 },
    (middle[0] ?? 0) * 1000,
    (middle[1] ?? 0) * 1000,
  );
  if (sheet === undefined) throw new Error('no sheet');
  const { ground } = sheet;
  const { pictures, pixelRatio } = sheetPictures(grid, ground, format.map, { scale, dpi: 300 });
  let farthest = 0;
  const place = new Float64Array(2);
  for (const picture of pictures) {
    const { piece } = picture;
    for (const [u, v] of [0, 0.25, 0.5, 0.75, 1].flatMap((a) => [0, 0.5, 1].map((b) => [a, b]))) {
      const xUm = piece.xUm + (u ?? 0) * piece.widthUm;
      const yUm = piece.yUm + (v ?? 0) * piece.heightUm;
      const eastM = (ground.westMm + ((xUm - format.map.xUm) / 1000) * scale) / 1000;
      const northM = (ground.northMm - ((yUm - format.map.yUm) / 1000) * scale) / 1000;
      geodeticFromGrid(grid, eastM, northM, place);
      const drawn = onPaper(picture, pixelRatio, [place[0] ?? 0, place[1] ?? 0]);
      farthest = Math.max(farthest, Math.hypot(drawn.xUm - xUm, drawn.yUm - yUm));
    }
  }
  return { farthest, count: pictures.length };
}

test(
  'every place of the map picture lies within half a millimetre of its grid place, at each scale and in each system',
  { tags: ['hot:geo'] },
  () => {
    for (const scale of PRINT_SCALES) {
      for (const [id, zone, lat, lon] of [
        ['wgs84-utm', 35, 41, 26.3],
        ['ed50-utm', 34, 38, 23.9],
        ['ggrs87-tm87', null, 39.5, 21],
        ['wgs84-utm', 33, 68, 12.5],
      ] as const) {
        const { farthest, count } = worst(id, zone as UtmZone | null, scale, lat, lon);
        expect
          .soft(farthest, `${id} 1:${String(scale)} at ${String(lat)}`)
          .toBeLessThan(TOLERANCE_UM);
        if (scale <= 50_000 && lat < 60)
          expect.soft(count, 'one piece, so names are whole').toBe(1);
      }
    }
  },
);
