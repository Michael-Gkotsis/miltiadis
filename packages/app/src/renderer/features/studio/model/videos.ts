/**
 * The videos of the open project: making, changing and removing them and their steps.
 *
 * @remarks
 * Owns: `createVideos`, the one way to change them, and the numbers it gives out.
 * Does not own: the first steps of a thing (`../lib/new-steps.ts`), how they are saved (`studio-part.ts`),
 * what a moment shows (`entities/moment`) or undo (the document of the project).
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
import { withFollowers } from '../lib/followers.ts';
import {
  endOf,
  STEP,
  stepsOf,
  stepsOfAll,
  type NewStep,
  type SceneThing,
} from '../lib/new-steps.ts';
import { canChange } from '../lib/step-choices.ts';
import { STUDIO_PART } from './studio-part.ts';

type NewVideo = Pick<SavedVideo, 'name' | 'view'>;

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
  /** Lets a layer of the map fade in at `atMs`; gives the id of that step. */
  readonly addLayer: (id: number, layer: string, atMs: number) => number;
  /**
   * Changes several steps, their order or which there are, as one step of the undo. A drag that starts from
   * the steps at its press gives those as `from`.
   */
  readonly editSteps: (
    id: number,
    recipe: (steps: readonly SavedStep[]) => readonly SavedStep[],
    gesture?: string,
    from?: readonly SavedStep[],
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
/** The most that the entry takes. */
const MOST_VIDEOS = 1000;
const MOST_STEPS = 10_000;
const MOST_TEXT = 20_000;
const MOST_HEIGHT_MM = 100_000_000;

function heldChange({
  targetMm,
  ...change
}: NonNullable<SavedStep['change']>): SavedStep['change'] {
  return {
    ...change,
    text: change.text === null ? null : savedText(change.text, MOST_TEXT),
    widthPx: change.widthPx === null ? null : heldWhole(change.widthPx, 1, 100),
    strengthPct: change.strengthPct === null ? null : heldWhole(change.strengthPct, 0, 100),
    sizePx: change.sizePx === null ? null : heldWhole(change.sizePx, 1, 500),
    radiusMm: change.radiusMm === null ? null : heldWhole(change.radiusMm, 1, DRAWN_LENGTH_MAX_MM),
    // Left out where there is none: an older version does not know the key.
    ...(targetMm != null && { targetMm: heldWhole(targetMm, 0, MOST_HEIGHT_MM) }),
  };
}

/** `step` as the entry takes it: inside the longest video there is, and no line that ends before it begins. */
function heldStep(step: SavedStep): SavedStep {
  const startMs = heldWhole(step.startMs, 0, VIDEO_MAX_MS);
  const fromShare = heldWhole(step.fromShare, 0, WHOLE_SHARE);
  return {
    ...step,
    startMs,
    lengthMs: heldWhole(step.lengthMs, 0, VIDEO_MAX_MS - startMs),
    fromShare,
    toShare: heldWhole(step.toShare, fromShare, WHOLE_SHARE),
    change: step.change && heldChange(step.change),
  };
}

/** A thing that cannot change has no step that says so, nor one that changes nothing: the entry would refuse it. */
const isKnown = (step: SavedStep): boolean =>
  step.kind !== 'changes' || step.thing.of === 'view' || (canChange(step) && step.change !== null);

/**
 * `video` as the entry takes it, long enough for its steps. An entry that could not be read again would hold
 * up saving the whole project, so nothing gets into the document but through here.
 */
function held(video: SavedVideo): SavedVideo {
  const steps = video.steps.filter(isKnown).slice(0, MOST_STEPS).map(heldStep);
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
  /** Puts new steps into a video; gives the id of the first. */
  const addSteps = (id: number, added: readonly NewStep[]): number => {
    const firstId = document.get(STUDIO_PART).lastId + 1;
    const steps = added.map((step, i) => ({ ...step, id: firstId + i }));
    document.change(STUDIO_PART, ({ videos }) => ({
      lastId: firstId + steps.length - 1,
      videos: videos.map((video) =>
        video.id === id ? held({ ...video, steps: [...video.steps, ...steps] }) : video,
      ),
    }));
    return firstId;
  };
  return {
    add: (video) => put(video, EMPTY_MS, []),
    makeFrom(video, things) {
      const { steps, lengthMs } = stepsOfAll(things);
      return put(video, Math.min(lengthMs, VIDEO_MAX_MS), steps);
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
    addThing: (id, thing, atMs) => addSteps(id, stepsOf(thing, atMs)),
    addLayer: (id, layer, atMs) =>
      addSteps(id, [{ ...STEP, thing: { of: 'layer', layer }, startMs: atMs }]),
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
    editSteps(id, recipe, gesture, from) {
      changeOne(
        id,
        (video) =>
          held({ ...video, steps: [...withFollowers(from ?? video.steps, recipe(video.steps))] }),
        gesture,
      );
    },
    changeStep(id, stepId, change, gesture) {
      changeOne(
        id,
        (video) =>
          held({
            ...video,
            steps: [
              ...withFollowers(
                video.steps,
                video.steps.map((step) => (step.id === stepId ? { ...step, ...change } : step)),
              ),
            ],
          }),
        gesture,
      );
    },
    removeStep(id, stepId) {
      changeOne(id, (video) => ({
        ...video,
        steps: [
          ...withFollowers(
            video.steps,
            video.steps.filter((step) => step.id !== stepId),
          ),
        ],
      }));
    },
  };
}
