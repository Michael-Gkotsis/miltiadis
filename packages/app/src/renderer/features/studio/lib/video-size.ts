/**
 * The shapes and sizes of a video.
 *
 * @remarks
 * Owns: the frame that the studio shows a video in, the sizes it is saved in, and the times of its frames.
 * Does not own: the encoder (`shared/video`) or drawing a frame (`../model/frames.ts`).
 * Runs in: every runtime. No DOM.
 *
 * INVARIANT: a view of a video is a view of the frame `STAGE`, whatever the size of the window or of the
 * file, so that the studio shows just what is saved: lines and letters take the same part of both.
 */
import type { SavedVideo } from '@miltiadis/domain';

export type VideoShape = SavedVideo['shape'];

/** UNITS: CSS pixels. */
export interface Size {
  readonly width: number;
  readonly height: number;
}

export const STAGE: Readonly<Record<VideoShape, Size>> = {
  wide: { width: 1280, height: 720 },
  'four-three': { width: 960, height: 720 },
  square: { width: 720, height: 720 },
};
const STAGE_HEIGHT = 720;

/** The shorter side of a saved video. UNITS: dots. */
export const HEIGHTS = [720, 1080, 2160] as const;
export type VideoHeight = (typeof HEIGHTS)[number];

export const FRAMES_PER_S = 30;

/** The dots of a frame, and of each CSS pixel of the stage. */
export function dotsOf(
  shape: VideoShape,
  heightPx: VideoHeight,
): { readonly widthPx: number; readonly heightPx: number; readonly pixelRatio: number } {
  const pixelRatio = heightPx / STAGE_HEIGHT;
  return { widthPx: STAGE[shape].width * pixelRatio, heightPx, pixelRatio };
}

/** The zoom at which the stage holds all that a window of `size` shows at `zoom`. */
export const zoomOnStage = (zoom: number, size: Size, shape: VideoShape): number =>
  zoom + Math.log2(Math.min(STAGE[shape].width / size.width, STAGE[shape].height / size.height));
