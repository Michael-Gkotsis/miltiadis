/**
 * The videos of the open project: making, changing and removing them and their steps.
 *
 * @remarks
 * Owns: `createVideos`, the one way to change them; the numbers it gives out; and the first version that
 * "Make from all drawings" gives.
 * Does not own: how they are saved (`studio-part.ts`), what a moment shows (`entities/moment`) or undo (the
 * document of the project).
 * Runs in: Electron renderer, without the DOM.
 */
import {
  DRAWN_LENGTH_MAX_MM,
  heldWhole,
  savedText,
  VIDEO_MAX_MS,
  WHOLE_SHARE,
  type SavedStep,
  type SavedVideo,
} from '@miltiadis/domain';
import type { ProjectDocument } from '@/entities/map-project/index.ts';
import { STUDIO_PART } from './studio-part.ts';

/** Something on the map that a video can show, as the tool that drew it describes it. */
export interface SceneThing {
  readonly of: 'drawing' | 'kept';
  readonly id: number;
  /** `line` is drawn along, `area` has its edge drawn before its fill, `rings` grow, `place` fades in. */
  readonly sort: 'line' | 'area' | 'rings' | 'place';
  /** Of range rings, how many there are. */
  readonly rings: number;
  readonly hasFill: boolean;
  readonly hasLabel: boolean;
  /** The line that it stands on, and how far along, 0 to 1: it appears as the line comes to it. */
  readonly on: { readonly id: number; readonly share: number } | null;
}

type NewVideo = Pick<SavedVideo, 'name' | 'view'>;
export type NewStep = Omit<SavedStep, 'id'>;

export interface Videos {
  /** Adds an empty video and gives its id; `null` where the project holds as many as it can. */
  readonly add: (video: NewVideo) => number | null;
  /** Adds a video in which `things` appear one after the other, and gives its id. */
  readonly makeFrom: (video: NewVideo, things: readonly SceneThing[]) => number | null;
  /** Changes with the same `gesture`, one after the other, are one step of the undo. */
  readonly change: (
    id: number,
    change: Partial<Omit<SavedVideo, 'id' | 'steps'>>,
    gesture?: string,
  ) => void;
  readonly remove: (id: number) => void;
  /** Adds a step at the end of the list and gives its id; a video grows with a step that ends after it. */
  readonly addStep: (id: number, step: NewStep) => number;
  /** Adds the steps in which `thing` appears, from `atMs` on, and gives the id of the first. */
  readonly addThing: (id: number, thing: SceneThing, atMs: number) => number;
  /** Changes several steps, their order or which there are, as one step of the undo. */
  readonly editSteps: (
    id: number,
    recipe: (steps: readonly SavedStep[]) => readonly SavedStep[],
    gesture?: string,
  ) => void;
  /** Adds words of the video's own, which fade in at `atMs`; gives the id of that step. */
  readonly addWords: (id: number, text: string, atMs: number) => number;
  readonly changeStep: (
    id: number,
    stepId: number,
    change: Partial<NewStep>,
    gesture?: string,
  ) => void;
  readonly removeStep: (id: number, stepId: number) => void;
}

const EMPTY_MS = 10_000;
/** What is seen before the first thing appears, and after the last one has. */
const PAUSE_MS = 500;
const END_MS = 2000;
const LINE_MS = 3000;
const SHORT_MS = 500;
const RING_MS = 800;

const STEP: Omit<NewStep, 'thing' | 'startMs'> = {
  kind: 'appears',
  lengthMs: SHORT_MS,
  pace: 'eased',
  way: 'fade',
  fromShare: 0,
  toShare: WHOLE_SHARE,
  isBackwards: false,
  hasRest: false,
  hasLength: false,
  change: null,
  view: null,
  follows: null,
};

/** The steps in which one thing appears, from `startMs` on. */
function stepsOf(thing: SceneThing, startMs: number): readonly NewStep[] {
  const { of, id, sort, rings, hasFill, hasLabel } = thing;
  if (of === 'kept') {
    const isAlong = sort === 'line';
    return [
      {
        ...STEP,
        thing: { of, id },
        startMs,
        way: isAlong ? 'along' : 'fade',
        lengthMs: isAlong ? LINE_MS : SHORT_MS,
      },
    ];
  }
  const part = (name: 'all' | 'line' | 'fill' | 'label'): NewStep['thing'] => ({
    of,
    id,
    part: name,
    ring: null,
  });
  // At one speed, so that what stands on a line can appear as the line comes to it.
  const along = { way: 'along', lengthMs: LINE_MS, pace: 'even' } as const;
  switch (sort) {
    case 'place':
      return [{ ...STEP, thing: part('all'), startMs }];
    case 'line':
      return [
        { ...STEP, ...along, thing: part('line'), startMs },
        ...(hasLabel ? [{ ...STEP, thing: part('label'), startMs: startMs + LINE_MS }] : []),
      ];
    case 'area':
      return [
        { ...STEP, ...along, thing: part('line'), startMs },
        ...(hasFill ? [{ ...STEP, thing: part('fill'), startMs: startMs + LINE_MS }] : []),
        ...(hasLabel ? [{ ...STEP, thing: part('label'), startMs: startMs + LINE_MS }] : []),
      ];
    case 'rings':
      return Array.from({ length: rings }, (_, ring) => ({
        ...STEP,
        thing: { of, id, part: 'ring', ring },
        way: 'grow',
        lengthMs: RING_MS,
        startMs: startMs + ring * RING_MS,
      }));
  }
}

const endOf = ({ startMs, lengthMs }: Pick<SavedStep, 'startMs' | 'lengthMs'>): number =>
  startMs + lengthMs;

/** The most that the entry takes. */
const MOST_VIDEOS = 1000;
const MOST_STEPS = 10_000;
const MOST_TEXT = 20_000;

/** `step` as the entry takes it: inside the longest video there is, and no line that ends before it begins. */
function heldStep(step: SavedStep): SavedStep {
  const startMs = heldWhole(step.startMs, 0, VIDEO_MAX_MS);
  const fromShare = heldWhole(step.fromShare, 0, WHOLE_SHARE);
  const { change } = step;
  return {
    ...step,
    startMs,
    lengthMs: heldWhole(step.lengthMs, 0, VIDEO_MAX_MS - startMs),
    fromShare,
    toShare: heldWhole(step.toShare, fromShare, WHOLE_SHARE),
    change: change && {
      ...change,
      text: change.text === null ? null : savedText(change.text, MOST_TEXT),
      widthPx: change.widthPx === null ? null : heldWhole(change.widthPx, 1, 100),
      strengthPct: change.strengthPct === null ? null : heldWhole(change.strengthPct, 0, 100),
      sizePx: change.sizePx === null ? null : heldWhole(change.sizePx, 1, 500),
      radiusMm:
        change.radiusMm === null ? null : heldWhole(change.radiusMm, 1, DRAWN_LENGTH_MAX_MM),
    },
  };
}

/**
 * `video` as the entry takes it, long enough for its steps. An entry that could not be read again would hold
 * up saving the whole project, so nothing gets into the document but through here.
 */
function held(video: SavedVideo): SavedVideo {
  const steps = video.steps.slice(0, MOST_STEPS).map(heldStep);
  const longest = steps.reduce((most, step) => Math.max(most, endOf(step)), 1);
  return {
    ...video,
    name: savedText(video.name, 400),
    lengthMs: heldWhole(video.lengthMs, longest, VIDEO_MAX_MS),
    words: video.words.slice(0, 1000).map((each) => ({
      id: each.id,
      text: savedText(each.text, MOST_TEXT),
      xMilli: heldWhole(each.xMilli, 0, 1000),
      yMilli: heldWhole(each.yMilli, 0, 1000),
      sizeMilli: heldWhole(each.sizeMilli, 5, 500),
    })),
    steps,
  };
}

export function createVideos(document: Pick<ProjectDocument, 'get' | 'change'>): Videos {
  /** Adds a video with `steps`; its number is the first of those given out. */
  const put = (
    { name, view }: NewVideo,
    lengthMs: number,
    steps: readonly NewStep[],
  ): number | null => {
    const { lastId, videos: before } = document.get(STUDIO_PART);
    if (before.length >= MOST_VIDEOS) return null;
    const id = lastId + 1;
    document.change(STUDIO_PART, ({ videos }) => ({
      lastId: id + steps.length,
      videos: [
        ...videos,
        held({
          id,
          name,
          shape: 'wide',
          lengthMs,
          view,
          words: [],
          hasTitle: true,
          hasScale: true,
          steps: steps.map((step, i) => ({ ...step, id: id + 1 + i })),
        }),
      ],
    }));
    return id;
  };
  const changeOne = (
    id: number,
    recipe: (video: SavedVideo) => SavedVideo,
    gesture?: string,
  ): void => {
    document.change(
      STUDIO_PART,
      (state) => ({
        ...state,
        videos: state.videos.map((each) => (each.id === id ? recipe(each) : each)),
      }),
      gesture,
    );
  };
  return {
    add: (video) => put(video, EMPTY_MS, []),
    makeFrom(video, things) {
      const lines = new Set(things.filter(({ sort }) => sort === 'line').map(({ id }) => id));
      const isOnLine = ({ on }: SceneThing): boolean => on !== null && lines.has(on.id);
      /** When each line begins. */
      const begins = new Map<number, number>();
      let at = PAUSE_MS;
      const inTurn = things
        .filter((thing) => !isOnLine(thing))
        .flatMap((thing) => {
          const made = stepsOf(thing, at);
          if (thing.of === 'drawing') begins.set(thing.id, at);
          at = Math.max(at, ...made.map(endOf));
          return made;
        });
      const onLines = things.filter(isOnLine).flatMap((thing) => {
        const { id = 0, share = 0 } = thing.on ?? {};
        return stepsOf(thing, (begins.get(id) ?? 0) + share * LINE_MS);
      });
      const steps = [...inTurn, ...onLines];
      at = Math.max(at, ...onLines.map(endOf));
      return put(video, Math.min(at + END_MS, VIDEO_MAX_MS), steps);
    },
    change(id, change, gesture) {
      changeOne(id, (video) => held({ ...video, ...change }), gesture);
    },
    remove(id) {
      document.change(STUDIO_PART, (state) => ({
        ...state,
        videos: state.videos.filter((each) => each.id !== id),
      }));
    },
    addStep(id, step) {
      const stepId = document.get(STUDIO_PART).lastId + 1;
      document.change(STUDIO_PART, ({ videos }) => ({
        lastId: stepId,
        videos: videos.map((video) =>
          video.id === id
            ? held({ ...video, steps: [...video.steps, { ...step, id: stepId }] })
            : video,
        ),
      }));
      return stepId;
    },
    addThing(id, thing, atMs) {
      const firstId = document.get(STUDIO_PART).lastId + 1;
      const steps = stepsOf(thing, atMs).map((step, i) => ({ ...step, id: firstId + i }));
      document.change(STUDIO_PART, ({ videos }) => ({
        lastId: firstId + steps.length - 1,
        videos: videos.map((video) =>
          video.id === id ? held({ ...video, steps: [...video.steps, ...steps] }) : video,
        ),
      }));
      return firstId;
    },
    addWords(id, text, atMs) {
      const wordsId = document.get(STUDIO_PART).lastId + 1;
      const stepId = wordsId + 1;
      const words = { id: wordsId, text, xMilli: 500, yMilli: 850, sizeMilli: 45 };
      const step = { ...STEP, id: stepId, thing: { of: 'words' as const, id: wordsId } };
      document.change(STUDIO_PART, ({ videos }) => ({
        lastId: stepId,
        videos: videos.map((video) =>
          video.id === id
            ? held({
                ...video,
                words: [...video.words, words],
                steps: [...video.steps, { ...step, startMs: atMs }],
              })
            : video,
        ),
      }));
      return stepId;
    },
    editSteps(id, recipe, gesture) {
      changeOne(id, (video) => held({ ...video, steps: [...recipe(video.steps)] }), gesture);
    },
    changeStep(id, stepId, change, gesture) {
      changeOne(
        id,
        (video) =>
          held({
            ...video,
            steps: video.steps.map((step) => (step.id === stepId ? { ...step, ...change } : step)),
          }),
        gesture,
      );
    },
    removeStep(id, stepId) {
      changeOne(id, (video) => ({
        ...video,
        steps: video.steps.filter((step) => step.id !== stepId),
      }));
    },
  };
}
