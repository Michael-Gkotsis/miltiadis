/**
 * Where the sheet, or the sheets on the map, stand in the room of the print window.
 *
 * @remarks
 * Owns: the size and place of the page on the screen, and the ground that the room shows behind sheets.
 * Does not own: the sheets (`print-plan.ts`) or drawing them (`../ui/`).
 * Runs in: every runtime. No DOM.
 *
 * UNITS: `Px` are CSS pixels from the top left corner of the room.
 */
import type { GridRectMm, PaperRect, SheetFormat } from '@miltiadis/domain';

export interface Size {
  readonly width: number;
  readonly height: number;
}
export interface Box extends Size {
  readonly left: number;
  readonly top: number;
}

/** Round the page, for its shadow; the line of help below it stands outside the room. */
const EDGE_PX = 28;
/** Of the room: what several sheets take of it, so that the ground round them is seen. */
const SHEETS_SHARE = 0.72;

/** The page as large as the room lets it be, and the map on it. */
export function pageIn(room: Size, { widthUm, heightUm, map }: SheetFormat) {
  const pxPerUm = Math.max(
    0,
    Math.min((room.width - 2 * EDGE_PX) / widthUm, (room.height - 2 * EDGE_PX) / heightUm),
  );
  const [width, height] = [widthUm * pxPerUm, heightUm * pxPerUm];
  const page: Box = {
    ...{ left: (room.width - width) / 2, top: (room.height - height) / 2 },
    ...{ width, height },
  };
  return { page, pxPerUm, map: boxOf(map, pxPerUm, page) };
}

const boxOf = ({ xUm, yUm, widthUm, heightUm }: PaperRect, pxPerUm: number, page: Box): Box => ({
  ...{ left: page.left + xUm * pxPerUm, top: page.top + yUm * pxPerUm },
  ...{ width: widthUm * pxPerUm, height: heightUm * pxPerUm },
});

/** The ground that fills the room when `ground` lies in its middle, and pixels to a millimetre of ground. */
export function roomGround(room: Size, ground: GridRectMm) {
  const [east, north] = [ground.eastMm - ground.westMm, ground.northMm - ground.southMm];
  const pxPerMm = SHEETS_SHARE * Math.min(room.width / east, room.height / north);
  const [freeEast, freeNorth] = [
    (room.width / pxPerMm - east) / 2,
    (room.height / pxPerMm - north) / 2,
  ];
  const shown: GridRectMm = {
    ...{ westMm: ground.westMm - freeEast, eastMm: ground.eastMm + freeEast },
    ...{ southMm: ground.southMm - freeNorth, northMm: ground.northMm + freeNorth },
  };
  return { shown, pxPerMm };
}

/** A rectangle of the ground in the room that shows `shown`. */
export const groundBox = (shown: GridRectMm, pxPerMm: number, rect: GridRectMm): Box => ({
  left: (rect.westMm - shown.westMm) * pxPerMm,
  top: (shown.northMm - rect.northMm) * pxPerMm,
  width: (rect.eastMm - rect.westMm) * pxPerMm,
  height: (rect.northMm - rect.southMm) * pxPerMm,
});
