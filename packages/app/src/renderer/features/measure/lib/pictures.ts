/**
 * Every picture that the layers of the drawings name (ADR-0074).
 *
 * @remarks
 * Owns: the paper of a note, and asking each kind of picture in turn.
 * Does not own: the fills (`fill-pictures.ts`) or the markers (`marker-pictures.ts`).
 * Runs in: Electron renderer.
 */
import type { OverlayPicture, OverlayPictures } from '@/shared/map-adapter/index.ts';
import { fillPicture } from './fill-pictures.ts';
import { markerPicture } from './marker-pictures.ts';
import { NOTE_PICTURE } from './overlay-layers.ts';
import { paletteOf, type Palette } from './paints.ts';

const SIDE_PX = 32;
const PIXEL_RATIO = 2;
/** From the edge of the paper to where its middle, which is stretched, begins. */
const CORNER_PX = 10;

function notePaper({ note, lightsEdge }: Palette): OverlayPicture | null {
  const context = new OffscreenCanvas(SIDE_PX, SIDE_PX).getContext('2d');
  if (context === null) return null;
  context.beginPath();
  context.roundRect(2, 2, SIDE_PX - 4, SIDE_PX - 4, 6);
  context.fillStyle = note;
  context.fill();
  context.lineWidth = 2.5;
  context.strokeStyle = lightsEdge;
  context.stroke();
  const { data } = context.getImageData(0, 0, SIDE_PX, SIDE_PX);
  const middle = [CORNER_PX, SIDE_PX - CORNER_PX] as const;
  return {
    width: SIDE_PX,
    height: SIDE_PX,
    data: new Uint8Array(data),
    pixelRatio: PIXEL_RATIO,
    stretch: { x: middle, y: middle },
  };
}

export const drawingPicture: OverlayPictures = (name, colors) => {
  const palette = paletteOf(colors);
  if (name === NOTE_PICTURE) return notePaper(palette);
  return fillPicture(name, palette) ?? markerPicture(name, palette);
};
