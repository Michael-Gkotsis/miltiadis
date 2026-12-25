/**
 * The markers as pictures: a form in the colour of the drawing with an edge that stands off the ground
 * (ADR-0074).
 *
 * @remarks
 * Owns: the forms, and drawing them on a canvas of their own.
 * Does not own: which marker a drawing has (`../model/measurement.ts`) or where it stands.
 * Runs in: Electron renderer.
 *
 * None of the forms is a square, a rectangle or a diamond: on official overlays those are the frames of
 * neutral, friendly and hostile units.
 */
import type { OverlayPicture } from '@/shared/map-adapter/index.ts';
import { MARKERS, PAINTS, type MarkerIcon, type Paint } from '../model/measurement.ts';
import { edgeOf, PAINT_COLORS, PLAIN_COLOR } from './paints.ts';

const NAME = 'drawing-marker';
/** UNITS: CSS pixels. The side of the picture that a marker of this size fills. */
export const MARKER_PX = 32;
/** So that the largest marker is still sharp on a fine screen. */
const PIXEL_RATIO = 3;

/** In a box of 24; the foot of a flag stands in the middle, where its place is. */
export const MARKER_PATHS: Readonly<Record<MarkerIcon, string>> = {
  dot: 'M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14z',
  ring: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16zM12 8a4 4 0 1 1 0 8a4 4 0 1 1 0-8z',
  triangle: 'M12 3.5L21 19.5H3z',
  cross:
    'M6.2 3.8L12 9.6L17.8 3.8L20.2 6.2L14.4 12L20.2 17.8L17.8 20.2L12 14.4L6.2 20.2L3.8 17.8L9.6 12L3.8 6.2z',
  star: 'M12 2.8L14.8 9L21.4 9.7L16.4 14.1L17.9 20.7L12 17.2L6.1 20.7L7.6 14.1L2.6 9.7L9.2 9z',
  flag: 'M11 1.5L21 5L13 8.7V12H11z',
  house: 'M12 3.5L20.5 11V20H3.5V11z',
  number: 'M12 2.5a9.5 9.5 0 1 0 0 19a9.5 9.5 0 1 0 0-19z',
};

export const markerPictureOf = (icon: MarkerIcon, paint: Paint | null): string =>
  `${NAME}/${icon}/${paint ?? 'plain'}`;

/** The picture of that name, or `null` where it is no marker. */
export function markerPicture(name: string): OverlayPicture | null {
  const [head, iconName, paintName] = name.split('/');
  const icon = MARKERS.find((each) => each === iconName);
  if (head !== NAME || icon === undefined) return null;
  const paint = PAINTS.find((each) => each === paintName) ?? null;
  const side = MARKER_PX * PIXEL_RATIO;
  const context = new OffscreenCanvas(side, side).getContext('2d');
  if (context === null) return null;
  context.scale(side / 24, side / 24);
  const form = new Path2D(MARKER_PATHS[icon]);
  context.lineJoin = 'round';
  context.lineWidth = 2.4;
  context.strokeStyle = edgeOf(paint);
  context.stroke(form);
  context.fillStyle = paint === null ? PLAIN_COLOR : PAINT_COLORS[paint];
  context.fill(form);
  const { data } = context.getImageData(0, 0, side, side);
  return { width: side, height: side, data: new Uint8Array(data), pixelRatio: PIXEL_RATIO };
}
