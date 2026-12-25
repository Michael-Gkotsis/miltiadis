import { useSyncExternalStore } from 'react';
import type { SavedStep, SavedVideo } from '@miltiadis/domain';
import type { Studio, StudioState, StudioThing } from '../model/studio.ts';

/** One part of the state: what does not need the moment is not drawn again while the video plays. */
export const useStudioState = <T>({ store }: Studio, pick: (state: StudioState) => T): T =>
  useSyncExternalStore(store.subscribe, () => pick(store.getState()));

/** The video that is shown and its chosen step. */
export function useVideo(studio: Studio): {
  readonly video: SavedVideo | null;
  readonly step: SavedStep | null;
} {
  const { subscribe } = studio.document.store;
  const stepId = useStudioState(studio, (state) => state.stepId);
  // Another video that is chosen draws this again; the videos themselves are the document's.
  useStudioState(studio, (state) => state.videoId);
  const video = useSyncExternalStore(subscribe, studio.video);
  return { video, step: video?.steps.find(({ id }) => id === stepId) ?? null };
}

/** What is on the map. */
export const useThings = (studio: Studio): readonly StudioThing[] =>
  useSyncExternalStore(studio.document.store.subscribe, studio.things);
