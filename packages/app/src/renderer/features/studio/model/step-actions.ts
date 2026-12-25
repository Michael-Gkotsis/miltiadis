/**
 * What a key does to the chosen step and the moment that is shown (`docs/design/keys.md`, "In the studio").
 *
 * @remarks
 * Owns: `stepActions`: going along the time by frames, seconds and edges, from one thing to the next, and the
 * changes of the chosen step that need no value.
 * Does not own: which key it is (`shared/lib/keys/studio-keys.ts`) or the changes themselves (`../lib/step-edits.ts`).
 * Runs in: Electron renderer.
 */
import { frameTimeMs, type SavedStep } from '@miltiadis/domain';
import { rowKeyOf, rowsOf } from '../lib/rows.ts';
import { beginningAt, edgesOf, endingAt, inTheWayOf, movedBy, without } from '../lib/step-edits.ts';
import { FRAMES_PER_S } from '../lib/video-size.ts';
import { SPEEDS, type Studio } from './studio.ts';

type Steps = readonly SavedStep[];

export interface StepActions {
  readonly toFrame: (by: -1 | 1) => void;
  readonly toSecond: (by: -1 | 1) => void;
  readonly toEdge: (by: -1 | 1) => void;
  readonly toThing: (by: -1 | 1) => void;
  /** Plays on or back, and faster when it does so already. */
  readonly run: (direction: -1 | 1) => void;
  readonly speedBy: (by: -1 | 1) => void;
  readonly beginHere: () => void;
  readonly endHere: () => void;
  readonly moveFrames: (by: number) => void;
  readonly remove: (isClosing: boolean) => void;
  readonly duplicate: () => void;
  readonly copyWay: () => void;
  readonly useWay: () => void;
  readonly toggleFollowing: () => void;
  readonly addWords: (text: string) => void;
  /** Adds the first thing of the map that is not in the video. */
  readonly addNext: () => void;
}

export function stepActions(studio: Studio): StepActions {
  const { store, videos } = studio;
  /** The step whose way was copied last. */
  let copied: SavedStep | null = null;
  const atMs = (): number => Math.round(store.getState().atMs);

  const edit = (recipe: (steps: Steps, id: number) => Steps): void => {
    const [video, step] = [studio.video(), studio.step()];
    if (video === null || step === null) return;
    videos.editSteps(video.id, (steps) => recipe(steps, step.id));
  };
  const speedBy = (by: -1 | 1): void => {
    const next = SPEEDS[SPEEDS.indexOf(store.getState().speed) + by];
    if (next !== undefined) studio.setSpeed(next);
  };
  return {
    speedBy,
    toFrame(by) {
      const frame = Math.round((store.getState().atMs * FRAMES_PER_S) / 1000);
      studio.seek(frameTimeMs(Math.max(0, frame + by), FRAMES_PER_S));
    },
    toSecond(by) {
      studio.seek(atMs() + by * 1000);
    },
    toEdge(by) {
      const video = studio.video();
      if (video === null) return;
      const edges = edgesOf(video.steps, video.lengthMs);
      const now = atMs();
      const next =
        by > 0 ? edges.find((edge) => edge > now) : edges.filter((edge) => edge < now).at(-1);
      if (next !== undefined) studio.seek(next);
    },
    toThing(by) {
      const video = studio.video();
      if (video === null) return;
      const rows = rowsOf(video.steps);
      const step = studio.step();
      const at = step === null ? -1 : rows.findIndex(({ key }) => key === rowKeyOf(step.thing));
      const next = rows[step === null && by < 0 ? rows.length - 1 : at + by];
      const [first] = next?.lanes[0] ?? [];
      if (first !== undefined) studio.pick(first.id);
    },
    run(direction) {
      if (store.getState().direction === direction) speedBy(1);
      else studio.play(direction);
    },
    beginHere() {
      edit((steps, id) => beginningAt(steps, id, atMs()));
    },
    endHere() {
      edit((steps, id) => endingAt(steps, id, atMs()));
    },
    moveFrames(by) {
      edit((steps, id) => movedBy(steps, id, Math.round((by * 1000) / FRAMES_PER_S)));
    },
    remove(isClosing) {
      edit((steps, id) => without(steps, id, isClosing));
      studio.pick(null);
    },
    duplicate() {
      const [video, step] = [studio.video(), studio.step()];
      if (video === null || step === null) return;
      studio.pick(videos.addStep(video.id, { ...step, startMs: step.startMs + step.lengthMs }));
    },
    copyWay() {
      copied = studio.step() ?? copied;
    },
    useWay() {
      const like = copied;
      if (like === null) return;
      edit((steps, id) => steps.map((step) => (step.id === id ? inTheWayOf(step, like) : step)));
    },
    toggleFollowing() {
      const step = studio.step();
      if (step !== null) studio.follow(!studio.isFollowed(step));
    },
    addWords(text) {
      const video = studio.video();
      if (video !== null) studio.pick(videos.addWords(video.id, text, atMs()));
    },
    addNext() {
      const video = studio.video();
      if (video === null) return;
      const there = new Set(video.steps.map(({ thing }) => rowKeyOf(thing)));
      const next = studio.things().find(({ of, id }) => !there.has(`${of}/${String(id)}`));
      if (next !== undefined) studio.pick(videos.addThing(video.id, next, atMs()));
    },
  };
}
