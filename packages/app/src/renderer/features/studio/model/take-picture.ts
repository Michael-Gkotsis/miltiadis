/**
 * One picture of the map as it stands, as a file (M2 plan 1.11, T103 and T104).
 *
 * @remarks
 * Owns: which part of the map is in the picture, and putting map, drawings and marks together as PNG or SVG.
 * Does not own: drawing the map at a size of its own (`shared/map-adapter`), the marks (`../lib`), the grid
 * for that part (the caller gives it) or the save dialog (`export:saveFile`).
 * Runs in: Electron renderer.
 */
import { ratioFor, type MapAdapter, type OverlayData } from '@/shared/map-adapter/index.ts';
import { dataAddressOf, svg } from '@/shared/lib/index.ts';
import { marksAsSvg, measureText, paintMarks } from '../lib/draw-marks.ts';
import { dotsToUnit, frameMarks, type Frame, type Mark } from '../lib/frame-marks.ts';

/** `clear` has the drawings alone, on nothing. */
export type PictureFile = 'png' | 'clear' | 'svg';

/** The overlays of the grid for a part of the map of this size round the middle of the window, by their ids. */
export type GridFor = (
  map: MapAdapter,
  size: { readonly width: number; readonly height: number },
) => ReadonlyMap<string, OverlayData>;

export interface PictureWish {
  readonly file: PictureFile;
  readonly widthPx: number;
  readonly heightPx: number;
  /** What stands on it; the scale is worked out here. */
  readonly marks: Pick<Frame, 'title' | 'marking' | 'credits'> & {
    readonly scale: Omit<NonNullable<Frame['scale']>, 'metresPerDot' | 'bearingDeg'> | null;
  };
}

/** The ground of an SVG picture: a photograph of the map, where PNG would take several times the room. */
const GROUND = { type: 'image/jpeg', quality: 0.95 };

function contextOf(canvas: OffscreenCanvas): OffscreenCanvasRenderingContext2D {
  const context = canvas.getContext('2d');
  if (context === null) throw new Error('picture: no canvas');
  return context;
}

/** @throws When the picture cannot be complete, or `signal` stops it. */
export async function takePicture(
  map: MapAdapter,
  gridFor: GridFor,
  { file, widthPx, heightPx, marks: wanted }: PictureWish,
  signal: AbortSignal,
): Promise<Uint8Array> {
  const pixelRatio = ratioFor(map.getBox(), { widthPx, heightPx });
  const pose = map.camera.pose();
  const size = { width: widthPx / pixelRatio, height: heightPx / pixelRatio };
  const frame: Frame = {
    widthPx,
    heightPx,
    ...wanted,
    scale: wanted.scale && {
      ...wanted.scale,
      metresPerDot: map.camera.view().metresPerPixel / pixelRatio,
      bearingDeg: pose.bearingDeg,
    },
  };
  const unit = dotsToUnit(frame);
  const marksWith = (context: OffscreenCanvasRenderingContext2D): readonly Mark[] =>
    frameMarks(frame, measureText(context));

  const picture = map.createPictureMap({
    widthPx,
    heightPx,
    pixelRatio,
    hasGround: file !== 'clear',
  });
  try {
    for (const [id, data] of gridFor(map, size)) picture.setData(id, data);
    if (file !== 'svg') {
      const canvas = await picture.draw(pose, signal);
      const context = contextOf(canvas);
      paintMarks(context, marksWith(context), unit);
      const blob = await canvas.convertToBlob({ type: 'image/png' });
      return new Uint8Array(await blob.arrayBuffer());
    }
    const { ground, nodes, width, height } = await picture.drawShapes(pose, 'map-', signal);
    const marks = marksWith(contextOf(new OffscreenCanvas(1, 1)));
    const href = await dataAddressOf(ground, GROUND);
    const written = svg(
      'svg',
      {
        xmlns: 'http://www.w3.org/2000/svg',
        width: widthPx,
        height: heightPx,
        viewBox: `0 0 ${String(width)} ${String(height)}`,
      },
      svg('image', { id: 'ground', href, width, height }),
      nodes,
      marksAsSvg(marks, unit / pixelRatio),
    );
    return new TextEncoder().encode(written);
  } finally {
    picture.destroy();
  }
}
