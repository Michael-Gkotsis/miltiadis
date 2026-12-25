/**
 * The pack that a project was made with: bringing it when the project is opened, and saying when it is not
 * here (`docs/plans/map-projects.md` section 3).
 *
 * @remarks
 * Owns: whether that pack was looked for in vain.
 * Does not own: opening a pack (`features/open-pack`), or the message (`features/manage-projects`).
 * Runs in: Electron renderer, in the chunk of the workspace's parts.
 */
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { MapProject } from '@/entities/map-project/index.ts';
import type { OpenPackModel } from '@/features/open-pack/index.ts';

export interface PackOfProject {
  readonly store: StoreApi<{ readonly isMissing: boolean }>;
  /** Puts the pack that the project was opened with on the map. */
  readonly useFirst: () => void;
  /** Shows the packs of the library. */
  readonly choose: () => void;
}

/** Brings the pack of each project that is opened from now on. */
export function followProject(
  { store: opened }: Pick<MapProject, 'store'>,
  { openKnown, show }: Pick<OpenPackModel, 'openKnown' | 'show'>,
): PackOfProject {
  const store = createStore(() => ({ isMissing: false }));
  const useFirst = (): void => {
    const { openings, openedWith } = opened.getState();
    store.setState({ isMissing: false });
    if (openedWith === null) return;
    const { id: uid, contentHash } = openedWith;
    void openKnown({ uid, contentHash }).then((isThere) => {
      // Another project was opened meanwhile, which looks for its own.
      if (opened.getState().openings === openings) store.setState({ isMissing: !isThere });
    });
  };
  opened.subscribe((state, before) => {
    if (state.openings !== before.openings) useFirst();
  });
  return { store, useFirst, choose: show };
}
