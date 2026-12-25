/**
 * Where the map stands, saved with the project and there again when it is opened
 * (`docs/plans/map-projects.md` section 2).
 *
 * @remarks
 * Owns: noting the view after each movement and each change of the relief, and going back to the saved one
 * once the pack of an opened project is on the map.
 * Does not own: opening the pack (`app/project`) or the form in which a view is saved (`map-part.ts`).
 * Runs in: Electron renderer.
 *
 * A view is no step of the undo, and looking at the map makes no project.
 */
import { isSameView, poseOf, savedView, type MapProject } from '@/entities/map-project/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { MAP_PART } from './map-part.ts';

/** What `packId` gives without a pack. */
type PackId = string | null;

export interface PresentView {
  /** Say this after another pack was put on the map. */
  readonly packChanged: () => void;
}

/**
 * Keeps the view of `map` with `project` from now on. `packId` is the pack on the map; while the map
 * `isOnLoan`, something else moves it for a time and then brings it back.
 */
export function keepPresentView(
  map: Pick<MapAdapter, 'camera' | 'onMoveEnd' | 'relief'>,
  { document, store }: Pick<MapProject, 'document' | 'store'>,
  packId: () => PackId,
  isOnLoan: () => boolean,
): PresentView {
  /** The saved view waits for this pack; false when none waits. */
  let isWaiting = false;
  let waitsFor: PackId = null;

  const goBack = (): void => {
    if (!isWaiting || waitsFor !== packId()) return;
    isWaiting = false;
    const { view } = document.get(MAP_PART);
    if (view !== null) map.camera.jumpTo(poseOf(view));
  };
  const opened = (): void => {
    waitsFor = store.getState().pack?.id ?? null;
    isWaiting = document.get(MAP_PART).view !== null;
    goBack();
  };

  const note = (): void => {
    // Until then the map stands where another pack put it, which says nothing of this project.
    if (isWaiting || isOnLoan()) return;
    const view = savedView(map.camera.pose());
    document.note(MAP_PART, (state) =>
      state.view !== null && isSameView(state.view, view) ? state : { ...state, view },
    );
  };
  map.onMoveEnd(note);
  // Raising the ground moves nothing.
  map.relief.onChange(note);
  let { openings } = store.getState();
  store.subscribe((state) => {
    // Work on another pack makes that one the pack of the project.
    if (isWaiting && (state.pack?.id ?? null) !== waitsFor) isWaiting = false;
    if (state.openings === openings) return;
    ({ openings } = state);
    opened();
  });
  opened();
  return { packChanged: goBack };
}
