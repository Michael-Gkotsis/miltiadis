/**
 * The frames of a video, drawn one after the other at their full size (ADR-0080).
 *
 * @remarks
 * Owns: `viewsOf`: what of the ground a video sees; `createFrames`: a hidden map of the size of the file, what a moment puts on it, the grid for its view,
 * and the marks over it. A frame that shows the same as the one before is not drawn again.
 * Does not own: what a moment is (`entities/moment`), the features of the drawings (their tool gives them), the
 * marks (`../lib`) or the file (`film.ts`, `step-pictures.ts`).
 * Runs in: Electron renderer.
 *
 * INVARIANT: a frame depends on the video and its time alone. It is drawn when it is ready, not when the clock
 * says, so a slow computer takes longer and gives the same video.
 */
import { WHOLE_SHARE, type SavedVideo } from '@miltiadis/domain';
import { heldPoseOf, poseOf } from '@/entities/map-project/index.ts';
import {
  isSameOnMap,
  lettersOf,
  momentOf,
  shownOf,
  type Moment,
  type PlaceOn,
} from '@/entities/moment/index.ts';
import {
  metresPerPixelAt,
  viewFrom,
  type AirLine,
  type GroupShares,
  type MapAdapter,
  type OverlayData,
  type ShareOf,
  type ViewState,
} from '@/shared/map-adapter/index.ts';
import type { FrameChart } from '../lib/chart-marks.ts';
import { measureText, paintMarks } from '../lib/draw-marks.ts';
import { dotsToUnit, frameMarks, type Frame, type FrameWords } from '../lib/frame-marks.ts';
import { dotsOf, STAGE, type VideoHeight } from '../lib/video-size.ts';
import type { OverlaysFor, PictureWish } from './take-picture.ts';

export interface Held {
  /** @throws When something could not be worked out. */
  readonly ready: () => Promise<void>;
  readonly release: () => void;
}

/** What the tools of the map say of a moment. */
export interface Scene {
  /** The overlays of what is drawn, by their ids, as they are at a moment and a scale. */
  readonly overlaysAt: (moment: Moment, metresPerPx: number) => ReadonlyMap<string, OverlayData>;
  /** The rest: the lines in the air over raised ground, and how much of each analysis raster and layer is there. */
  readonly restAt: (moment: Moment) => {
    readonly air: readonly AirLine[];
    readonly shareOf: ShareOf;
    readonly groups: GroupShares;
  };
  /** The height profile that stands beside the map; null for none. */
  readonly chartAt: (moment: Moment) => FrameChart | null;
  /** Calls `heard` whenever a profile may have changed; the result ends it. */
  readonly onChart: (heard: () => void) => () => void;
  /**
   * Holds what depends on the view, such as slopes and the packs beside the open one, for all `views` at once.
   * `ready` resolves once that and all else that the video shows is there; until `release` it stays. `views` is asked once at most, and only if needed.
   */
  readonly hold: (views: () => readonly ViewState[]) => Held;
  /** Works out what is there at `moment` alone, such as a line on its way to another target. */
  readonly ready: (moment: Moment) => Promise<void>;
  readonly placeOn: PlaceOn;
  readonly gridFor: OverlaysFor;
}

/** What stands on a video beside its own words. */
export type VideoMarks = Omit<PictureWish['marks'], 'words' | 'chart'>;

export interface Frames {
  /**
   * The frame at `atMs`; the canvas is used again by the next one.
   *
   * @throws When it cannot be complete, or `signal` stops it.
   */
  readonly draw: (atMs: number, signal: AbortSignal) => Promise<OffscreenCanvas>;
  /** Whether the frames at two times show the same. */
  readonly isSame: (atMs: number, otherMs: number) => boolean;
  readonly destroy: () => void;
}

/** The words of `video` as they are at `moment`. */
export function wordsAt(
  { words }: Pick<SavedVideo, 'words'>,
  moment: Moment,
): readonly FrameWords[] {
  return words.map(({ id, text, xMilli, yMilli, sizeMilli }) => {
    const { opacity, letters, grown, changes } = shownOf(moment, { of: 'words', id });
    // Words change halfway through the step.
    const now = changes.reduce(
      (before, { step, share }) =>
        share * 2 < WHOLE_SHARE ? before : (step.change?.text ?? before),
      text,
    );
    const said = lettersOf(now, letters);
    const size = (sizeMilli / 1000) * grown;
    return { text: said, x: xMilli / 1000, y: yMilli / 1000, size, opacity };
  });
}

/** The marks of a frame that shows `moment`, for a picture of so many dots. */
export function frameAt(
  video: Pick<SavedVideo, 'words'>,
  moment: Moment,
  marks: VideoMarks,
  chart: FrameChart | null,
  size: { readonly widthPx: number; readonly heightPx: number; readonly pixelRatio: number },
): Frame {
  const { center, zoom, bearingDeg } = poseOf(moment.view);
  return {
    widthPx: size.widthPx,
    heightPx: size.heightPx,
    ...marks,
    scale: marks.scale && {
      ...marks.scale,
      metresPerDot: metresPerPixelAt(center.latDeg, zoom) / size.pixelRatio,
      bearingDeg,
    },
    words: wordsAt(video, moment),
    chart,
  };
}

/** UNITS: ms. Between two of these the view of a video moves on by little. */
const LOOK_MS = 250;

/** The views from which `video` is seen, close enough to one another that no ground between them is left out. */
export function viewsOf(video: SavedVideo, placeOn: PlaceOn): readonly ViewState[] {
  // Between its steps the view stands still, and nothing else moves it.
  const steps = video.steps.filter(({ thing }) => thing.of === 'view');
  const times = steps.flatMap(({ startMs, lengthMs }) => [
    ...Array.from({ length: Math.ceil(lengthMs / LOOK_MS) }, (_, i) => startMs + i * LOOK_MS),
    startMs + lengthMs,
  ]);
  const views = [0, ...times.sort((a, b) => a - b)].map(
    (atMs) => momentOf({ view: video.view, steps }, atMs, placeOn).view,
  );
  return views
    .filter((view, i) => i === 0 || JSON.stringify(view) !== JSON.stringify(views[i - 1]))
    .map((view) => viewFrom(heldPoseOf(view), STAGE[video.shape]));
}

export function createFrames(
  map: Pick<MapAdapter, 'createPictureMap'>,
  scene: Scene,
  video: SavedVideo,
  heightPx: VideoHeight,
  marks: VideoMarks,
): Frames {
  const size = dotsOf(video.shape, heightPx);
  const views = [video.view, ...video.steps.flatMap(({ view }) => view ?? [])];
  const picture = map.createPictureMap({ ...size, isRaised: views.some(({ is3d }) => is3d) });
  const canvas = new OffscreenCanvas(size.widthPx, size.heightPx);
  const context = canvas.getContext('2d');
  if (context === null) throw new Error('frames: no canvas');
  let before: Moment | null = null;
  /** The moment that `isSame` worked out last: it is asked about one frame after the other. */
  let last: { atMs: number; moment: Moment } | null = null;

  const put = (overlays: ReadonlyMap<string, OverlayData>): void => {
    for (const [id, data] of overlays) picture.setData(id, data);
  };
  const isSameFrom = (a: Moment, b: Moment): boolean =>
    JSON.stringify(a.view) === JSON.stringify(b.view);
  return {
    isSame(atMs, otherMs) {
      const a = last?.atMs === atMs ? last.moment : momentOf(video, atMs, scene.placeOn);
      const b = momentOf(video, otherMs, scene.placeOn);
      last = { atMs: otherMs, moment: b };
      return isSameOnMap(a, b) && isSameFrom(a, b);
    },
    async draw(atMs, signal) {
      const moment = momentOf(video, atMs, scene.placeOn);
      const isSameView = before !== null && isSameFrom(before, moment);
      const isSame = before !== null && isSameOnMap(before, moment);
      if (isSame && isSameView) return canvas;
      await scene.ready(moment);
      const pose = heldPoseOf(moment.view);
      const isScaled = before?.view.zoomMilli !== moment.view.zoomMilli || !isSameView;
      if (!isSame || before?.view.is3d !== moment.view.is3d) {
        const { air, shareOf, groups } = scene.restAt(moment);
        picture.setGroupShares(groups);
        picture.setShares(shareOf);
        picture.setAir(air);
      }
      if (!isSame || isScaled) {
        put(scene.overlaysAt(moment, metresPerPixelAt(pose.center.latDeg, pose.zoom)));
      }
      if (!isSameView) put(scene.gridFor(pose, STAGE[video.shape]));
      const drawn = await picture.draw(pose, signal);
      const frame = frameAt(video, moment, marks, scene.chartAt(moment), size);
      context.clearRect(0, 0, size.widthPx, size.heightPx);
      context.drawImage(drawn, 0, 0);
      paintMarks(context, frameMarks(frame, measureText(context)), dotsToUnit(frame));
      before = moment;
      return canvas;
    },
    destroy() {
      picture.destroy();
    },
  };
}
