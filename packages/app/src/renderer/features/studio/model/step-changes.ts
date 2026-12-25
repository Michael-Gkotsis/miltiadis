/**
 * What the studio does to the chosen step and to the view at the moment that is shown (M2 plan 1.11, T106).
 *
 * @remarks
 * Owns: taking the view of the map, letting a thing come, change or leave, and a view that follows a line.
 * Does not own: writing the steps (`videos.ts`), which steps go along with a changed one
 * (`../lib/followers.ts`), or the moment and the choice (`studio.ts`).
 * Runs in: Electron renderer.
 */
import { WHOLE_SHARE, type SavedMapView, type SavedStep, type SavedVideo } from '@miltiadis/domain';
import { poseOf, savedView } from '@/entities/map-project/index.ts';
import { keyOf, momentOf, type PlaceOn } from '@/entities/moment/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { isFollowerOf, runOf } from '../lib/followers.ts';
import { canChange } from '../lib/step-choices.ts';
import type { Videos } from './videos.ts';

export interface StepChanges {
  /** Lets the view come to where the map stands now, by the moment that is shown. */
  readonly takeView: () => void;
  /** Lets the chosen step of the view end where the map stands now, and shows that moment. */
  readonly replaceView: () => void;
  /**
   * Lets the chosen step of the view end on ground raised so many times, or on the flat map with null, and
   * shows that moment. Raised ground is tilted, else nothing of it is seen.
   */
  readonly raiseTo: (times: number | null) => void;
  /** Lets it end tilted so far. UNITS: degrees from straight down. */
  readonly tiltTo: (deg: number) => void;
  /** Chooses how the chosen step's thing comes, changes or leaves; adds that at the moment where it has none. */
  readonly turnTo: (kind: SavedStep['kind']) => void;
  /** Lets the chosen step's thing change at the moment that is shown, also where it changes already. */
  readonly changeHere: () => void;
  /** Lets the view follow the chosen step's line for as long as it runs, or no longer. */
  readonly follow: (isFollowing: boolean) => void;
  readonly isFollowed: (step: SavedStep) => boolean;
}

export interface StepChangesDeps {
  readonly videos: Videos;
  readonly video: () => SavedVideo | null;
  readonly step: () => SavedStep | null;
  readonly mapNow: () => MapAdapter | null;
  readonly placeOn: PlaceOn;
  /** The moment that is shown. UNITS: whole milliseconds. */
  readonly atMs: () => number;
  readonly pick: (stepId: number) => void;
  /** Told of a view before the video has it, since the map stands there already. */
  readonly onView: (view: SavedMapView) => void;
  /** Shows another moment. UNITS: milliseconds. */
  readonly goTo: (ms: number) => void;
}

/** How long the view takes to come to a place that was taken. */
const VIEW_MS = 1500;

/** UNITS: degrees from straight down. How far a view tilts when its ground is raised. */
const RAISED_TILT_DEG = 55;

/** A change that leaves all as it is. */
const NO_CHANGE = {
  paint: null,
  line: null,
  widthPx: null,
  fill: null,
  strengthPct: null,
  text: null,
  sizePx: null,
  radiusMm: null,
  place: null,
} as const satisfies NonNullable<SavedStep['change']>;
const STEP_MS = 500;

/** What a step of the view has, but for when and where to. */
const VIEW_STEP = {
  thing: { of: 'view' },
  kind: 'changes',
  way: 'fade',
  pace: 'eased',
  fromShare: 0,
  toShare: WHOLE_SHARE,
  isBackwards: false,
  hasRest: false,
  hasLength: false,
  change: null,
  follows: null,
} as const satisfies Partial<SavedStep>;

export function createStepChanges(deps: StepChangesDeps): StepChanges {
  const { videos, video, step, mapNow, placeOn, atMs, pick, onView, goTo } = deps;

  const followerOf = (line: SavedStep): SavedStep | undefined =>
    video()?.steps.find((each) => isFollowerOf(each, line));

  const add = (like: SavedStep, kind: SavedStep['kind']): void => {
    const present = video();
    const isChange = kind === 'changes';
    if (present === null || like.thing.of === 'view' || (isChange && !canChange(like))) return;
    pick(
      videos.addStep(present.id, {
        ...like,
        kind,
        startMs: atMs(),
        lengthMs: like.way === 'along' && !isChange ? like.lengthMs : STEP_MS,
        way: isChange ? 'fade' : like.way,
        hasRest: false,
        hasLength: false,
        change: isChange ? NO_CHANGE : null,
      }),
    );
  };

  const replaceView = (): void => {
    const [map, present, chosen] = [mapNow(), video(), step()];
    if (map === null || present === null || chosen?.thing.of !== 'view') return;
    const view = savedView(map.camera.pose());
    onView(view);
    videos.changeStep(present.id, chosen.id, { view, follows: null });
    goTo(chosen.startMs + chosen.lengthMs);
  };

  /** Another end for the chosen step of the view. */
  const endWith = (change: Partial<SavedMapView>, gesture?: string): void => {
    const [present, chosen] = [video(), step()];
    if (present === null || chosen?.view == null) return;
    // What the ground is at the middle is not known before the map stands there.
    const view = { ...chosen.view, ...change, centreHeightMm: null };
    videos.changeStep(present.id, chosen.id, { view }, gesture);
    goTo(chosen.startMs + chosen.lengthMs);
  };

  return {
    replaceView,
    raiseTo(times) {
      const pitch = step()?.view?.pitchMilliDeg ?? 0;
      if (times === null) endWith({ is3d: false, pitchMilliDeg: 0 });
      else {
        endWith({
          is3d: true,
          heightScaleMilli: Math.round(times * 1000),
          pitchMilliDeg: pitch > 0 ? pitch : RAISED_TILT_DEG * 1000,
        });
      }
    },
    tiltTo(deg) {
      endWith({ pitchMilliDeg: Math.round(deg * 1000) }, `studio-tilt-${String(step()?.id)}`);
    },
    takeView() {
      const [map, present] = [mapNow(), video()];
      if (map === null || present === null) return;
      const view = savedView(map.camera.pose());
      const at = atMs();
      onView(view);
      // At the start it is where the video begins.
      if (at === 0) {
        videos.change(present.id, { view });
        return;
      }
      const chosen = step();
      // A step of another moment stays chosen after a jump in time; its view is not this one's.
      const isHere =
        chosen?.thing.of === 'view' &&
        at > chosen.startMs &&
        at <= chosen.startMs + chosen.lengthMs;
      if (isHere) {
        replaceView();
        return;
      }
      const lengthMs = Math.min(VIEW_MS, at);
      pick(videos.addStep(present.id, { ...VIEW_STEP, startMs: at - lengthMs, lengthMs, view }));
    },
    turnTo(kind) {
      const chosen = step();
      if (chosen === null || chosen.kind === kind) return;
      const key = keyOf(chosen.thing);
      const there = video()?.steps.find((each) => each.kind === kind && keyOf(each.thing) === key);
      if (there === undefined) add(chosen, kind);
      else pick(there.id);
    },
    changeHere() {
      const chosen = step();
      if (chosen !== null) add(chosen, 'changes');
    },
    isFollowed: (line) => followerOf(line) !== undefined,
    follow(isFollowing) {
      const [present, line] = [video(), step()];
      if (present === null || line?.thing.of !== 'drawing' || line.way !== 'along') return;
      const follower = followerOf(line);
      if (!isFollowing) {
        if (follower !== undefined) videos.removeStep(present.id, follower.id);
        return;
      }
      if (follower !== undefined) return;
      const { view } = momentOf(present, line.startMs, placeOn);
      const end = placeOn(line.thing.id, (line.isBackwards ? 0 : line.toShare) / WHOLE_SHARE);
      if (end === null) return;
      videos.addStep(present.id, {
        ...VIEW_STEP,
        ...runOf(line),
        view: savedView({ ...poseOf(view), center: end }),
        follows: line.thing.id,
      });
    },
  };
}
