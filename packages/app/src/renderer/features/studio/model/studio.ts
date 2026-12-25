/**
 * The studio while it is open: which video and which step, the moment that the map shows, and playing
 * (M2 plan 1.11, T106; ADR-0080).
 *
 * @remarks
 * Owns: `createStudio`: opening and leaving, the moment, playing on and back, what is chosen, and putting the
 * moment on the map and the map at its view.
 * Does not own: the videos (`videos.ts`, in the project), what a moment holds (`entities/moment`), painting it
 * (the tools), saving a video (`saving.ts`) or the screen (`../ui`).
 * Runs in: Electron renderer.
 *
 * INVARIANT: nothing here is part of the project: playing and looking are no steps of the undo.
 */
import type { SavedMapView, SavedStep, SavedVideo } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import {
  isSameView,
  poseOf,
  savedView,
  type ProjectDocument,
} from '@/entities/map-project/index.ts';
import { keyOf, momentOf, momentOnMapOf, type Moment } from '@/entities/moment/index.ts';
import type { CameraPose, MapAdapter } from '@/shared/map-adapter/index.ts';
import { zoomOnStage, type Size } from '../lib/video-size.ts';
import type { Scene, VideoMarks } from './frames.ts';
import { STUDIO_PART } from './studio-part.ts';
import { createVideos, type SceneThing, type Videos } from './videos.ts';

export const SPEEDS = [0.25, 0.5, 1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];

export interface StudioState {
  readonly isOpen: boolean;
  readonly videoId: number | null;
  /** The moment that the map shows. UNITS: milliseconds from the start of the video. */
  readonly atMs: number;
  /** 1 while it plays on, -1 while it plays back, 0 while it stands. */
  readonly direction: -1 | 0 | 1;
  readonly speed: Speed;
  readonly isRepeating: boolean;
  /** The step that is chosen. */
  readonly stepId: number | null;
}

/** A thing as the list of the studio shows it. */
export interface StudioThing extends SceneThing {
  readonly name: string;
  /** What it is painted with, as CSS takes it. */
  readonly color: string;
}

export interface StudioDeps {
  readonly document: ProjectDocument;
  readonly mapNow: () => MapAdapter | null;
  readonly scene: Scene;
  /** What can be in a video, in the order of the map's list. */
  readonly things: () => readonly StudioThing[];
  /** The colours that a drawing can have, as CSS takes them. */
  readonly paints: Readonly<Record<Paint, string>>;
  /** What stands on a video beside its own words. */
  readonly marksOf: (video: SavedVideo) => VideoMarks;
}

export type Paint = NonNullable<NonNullable<SavedStep['change']>['paint']>;

export interface Studio extends Pick<StudioDeps, 'paints' | 'marksOf' | 'mapNow'> {
  readonly store: StoreApi<StudioState>;
  readonly document: ProjectDocument;
  readonly videos: Videos;
  readonly things: () => readonly StudioThing[];
  readonly open: () => void;
  /** Back to the map as it was. */
  readonly close: () => void;
  readonly all: () => readonly SavedVideo[];
  /** The video that is shown; null while there is none. */
  readonly video: () => SavedVideo | null;
  readonly step: () => SavedStep | null;
  readonly choose: (videoId: number) => void;
  /** Makes a video with `name` and shows it: empty, or of all that is drawn. */
  readonly make: (name: string, isOfAll: boolean) => void;
  readonly pick: (stepId: number | null) => void;
  /** Goes to a moment and stays there. */
  readonly seek: (ms: number) => void;
  readonly play: (direction?: -1 | 1) => void;
  readonly stop: () => void;
  readonly setSpeed: (speed: Speed) => void;
  readonly setRepeating: (isRepeating: boolean) => void;
  /** Lets the view come to where the map stands now, by the moment that is shown. */
  readonly takeView: () => void;
  /** Chooses how the chosen step's thing comes, changes or leaves; adds that at the moment where it has none. */
  readonly turnTo: (kind: SavedStep['kind']) => void;
  /** Lets the chosen step's thing change at the moment that is shown, also where it changes already. */
  readonly changeHere: () => void;
  /** Lets the view follow the chosen step's line for as long as it runs, or no longer. */
  readonly follow: (isFollowing: boolean) => void;
  readonly isFollowed: (step: SavedStep) => boolean;
  /** The moment of the video that is on the map. */
  readonly moment: () => Moment | null;
}

const CLOSED: StudioState = {
  isOpen: false,
  videoId: null,
  atMs: 0,
  direction: 0,
  speed: 1,
  isRepeating: false,
  stepId: null,
};

/** How long the view takes to come to a place that was taken. */
const VIEW_MS = 1500;
/** While it plays, the grid and what else waits for the map to rest is painted this often. */
const REST_MS = 200;
/** A tab that was asleep does not jump on. */
const LONGEST_TICK_MS = 100;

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
  toShare: 65_536,
  isBackwards: false,
  hasRest: false,
  hasLength: false,
  change: null,
  follows: null,
} as const satisfies Partial<SavedStep>;

export function createStudio(deps: StudioDeps): Studio {
  const { document, mapNow, scene, things, paints, marksOf } = deps;
  const store = createStore<StudioState>()(() => CLOSED);
  const videos = createVideos(document);
  /** Where the map stood before the studio was opened. */
  let before: { readonly pose: CameraPose; readonly size: Size } | null = null;
  let frame = 0;
  let tickedAt: number | null = null;
  /** The view that the video gave the map last: until it gives another, the map can be moved by hand. */
  let given: SavedMapView | null = null;
  /** When the map last came to rest while it plays: what follows the view is then painted again. */
  let restedAt = 0;

  const all = (): readonly SavedVideo[] => document.get(STUDIO_PART).videos;
  const video = (): SavedVideo | null => {
    const { videoId } = store.getState();
    return all().find(({ id }) => id === videoId) ?? all()[0] ?? null;
  };
  const step = (): SavedStep | null => {
    const { stepId } = store.getState();
    return video()?.steps.find(({ id }) => id === stepId) ?? null;
  };
  const moment = (): Moment | null => {
    const present = video();
    return present && momentOf(present, Math.floor(store.getState().atMs), scene.placeOn);
  };

  /** Puts the moment on the map; the view only where the video moves it. */
  const show = (isViewWanted = false): void => {
    const map = mapNow();
    const { isOpen, direction } = store.getState();
    if (map === null || !isOpen) return;
    const now = moment();
    momentOnMapOf(map).setState({ moment: now });
    if (now === null) return;
    if (!isViewWanted && given !== null && isSameView(given, now.view)) return;
    given = now.view;
    const at = performance.now();
    const isUnderWay = direction !== 0 && at - restedAt < REST_MS;
    if (!isUnderWay) restedAt = at;
    map.camera.jumpTo(poseOf(now.view), isUnderWay);
  };

  const rest = (): void => {
    cancelAnimationFrame(frame);
    tickedAt = null;
    if (store.getState().direction !== 0) store.setState({ direction: 0 });
  };
  const tick = (now: number): void => {
    const { direction, speed, isRepeating, atMs } = store.getState();
    const lengthMs = video()?.lengthMs ?? 0;
    const passed = Math.min(now - (tickedAt ?? now), LONGEST_TICK_MS) * speed * direction;
    tickedAt = now;
    const next = atMs + passed;
    const isOver = direction > 0 ? next >= lengthMs : next <= 0;
    if (isOver && !isRepeating) {
      rest();
      store.setState({ atMs: direction > 0 ? lengthMs : 0 });
      show(true);
      return;
    }
    store.setState({ atMs: isOver ? (direction > 0 ? 0 : lengthMs) : next });
    show();
    frame = requestAnimationFrame(tick);
  };

  const seek = (ms: number): void => {
    rest();
    store.setState({ atMs: Math.min(Math.max(0, Math.round(ms)), video()?.lengthMs ?? 0) });
    show(true);
  };
  const choose = (videoId: number): void => {
    store.setState({ videoId, stepId: null });
    seek(0);
  };
  document.store.subscribe(() => {
    const { atMs, isOpen } = store.getState();
    if (!isOpen) return;
    const lengthMs = video()?.lengthMs ?? 0;
    if (atMs > lengthMs) store.setState({ atMs: lengthMs });
    show();
  });

  /** The step of the view that goes with the run of a line. */
  const followerOf = (line: SavedStep): SavedStep | undefined =>
    line.thing.of === 'drawing' && line.way === 'along'
      ? video()?.steps.find(
          ({ follows, startMs, lengthMs }) =>
            line.thing.of === 'drawing' &&
            follows === line.thing.id &&
            startMs === line.startMs &&
            lengthMs === line.lengthMs,
        )
      : undefined;

  const add = (like: SavedStep, kind: SavedStep['kind']): void => {
    const present = video();
    if (present === null || like.thing.of === 'view') return;
    const isChange = kind === 'changes';
    const id = videos.addStep(present.id, {
      ...like,
      kind,
      startMs: Math.round(store.getState().atMs),
      lengthMs: like.way === 'along' && !isChange ? like.lengthMs : STEP_MS,
      way: isChange ? 'fade' : like.way,
      hasRest: false,
      hasLength: false,
      change: isChange ? NO_CHANGE : null,
    });
    store.setState({ stepId: id });
  };

  return {
    store,
    document,
    mapNow,
    paints,
    marksOf,
    videos,
    things,
    all,
    video,
    step,
    moment,
    seek,
    choose,
    open() {
      const map = mapNow();
      if (map === null || store.getState().isOpen) return;
      const { width, height } = map.getBox();
      before = { pose: map.camera.pose(), size: { width, height } };
      given = null;
      store.setState({ ...CLOSED, isOpen: true, videoId: all()[0]?.id ?? null });
      show(true);
    },
    close() {
      rest();
      const map = mapNow();
      store.setState(CLOSED);
      if (map === null) return;
      momentOnMapOf(map).setState({ moment: null });
      if (before !== null) map.camera.jumpTo(before.pose);
    },
    make(name, isOfAll) {
      if (before === null) return;
      // Where the map stood before the studio, with all that the window showed.
      const { pose, size } = before;
      const view = savedView({ ...pose, zoom: zoomOnStage(pose.zoom, size, 'wide') });
      const id = isOfAll ? videos.makeFrom({ name, view }, things()) : videos.add({ name, view });
      if (id !== null) choose(id);
    },
    pick(stepId) {
      store.setState({ stepId });
    },
    play(direction = 1) {
      const present = video();
      if (present === null) return;
      rest();
      const { atMs } = store.getState();
      const isAtEnd = direction > 0 ? atMs >= present.lengthMs : atMs <= 0;
      store.setState({
        direction,
        atMs: isAtEnd ? (direction > 0 ? 0 : present.lengthMs) : atMs,
      });
      show(true);
      frame = requestAnimationFrame(tick);
    },
    stop() {
      if (store.getState().direction === 0) return;
      rest();
      store.setState(({ atMs }) => ({ atMs: Math.round(atMs) }));
      show(true);
    },
    setSpeed(speed) {
      store.setState({ speed });
    },
    setRepeating(isRepeating) {
      store.setState({ isRepeating });
    },
    takeView() {
      const [map, present] = [mapNow(), video()];
      if (map === null || present === null) return;
      const view = savedView(map.camera.pose());
      const { atMs } = store.getState();
      given = view;
      // At the start it is where the video begins.
      if (atMs === 0) {
        videos.change(present.id, { view });
        return;
      }
      const chosen = step();
      if (chosen?.thing.of === 'view') {
        videos.changeStep(present.id, chosen.id, { view, follows: null });
        return;
      }
      const lengthMs = Math.min(VIEW_MS, atMs);
      const id = videos.addStep(present.id, {
        ...VIEW_STEP,
        startMs: atMs - lengthMs,
        lengthMs,
        view,
      });
      store.setState({ stepId: id });
    },
    turnTo(kind) {
      const chosen = step();
      if (chosen === null || chosen.kind === kind) return;
      const key = keyOf(chosen.thing);
      const there = video()?.steps.find((each) => each.kind === kind && keyOf(each.thing) === key);
      if (there === undefined) add(chosen, kind);
      else store.setState({ stepId: there.id });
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
      const { view } = momentOf(present, line.startMs, scene.placeOn);
      const end = scene.placeOn(line.thing.id, (line.isBackwards ? 0 : line.toShare) / 65_536);
      if (end === null) return;
      const pose = poseOf(view);
      videos.addStep(present.id, {
        ...VIEW_STEP,
        startMs: line.startMs,
        lengthMs: line.lengthMs,
        pace: line.pace,
        fromShare: line.fromShare,
        toShare: line.toShare,
        isBackwards: line.isBackwards,
        view: savedView({ ...pose, center: end }),
        follows: line.thing.id,
      });
    },
  };
}
