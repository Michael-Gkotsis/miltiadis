import type { ReactNode } from 'react';
import { createStore, type StoreApi } from 'zustand/vanilla';

/** The chapters, in the order in which they are read. Each is a file of `features/guide/chapters`. */
export const GUIDE_CHAPTERS = [
  'first-steps',
  'screen',
  'move',
  'draw',
  'drawings',
  'terrain',
  'relief',
  'sheets',
  'projects',
  'studio',
  'print',
  'pack',
  'several-packs',
  'pack-files',
  'heights',
  'drone',
  'refused',
  'keys',
  'buttons',
  'words',
] as const;

export type GuideChapter = (typeof GUIDE_CHAPTERS)[number];

/** A chapter, or one section of it. */
export interface GuidePlace {
  readonly chapter: GuideChapter;
  readonly section: string | null;
}

/** The places that windows and cards link to. A test holds each to a section that exists. */
export const GUIDE_LINKS = {
  newPack: { chapter: 'pack', section: 'make' },
  packFiles: { chapter: 'pack-files', section: null },
  refusedFile: { chapter: 'refused', section: null },
  quality: { chapter: 'pack', section: 'quality' },
  joinPacks: { chapter: 'several-packs', section: 'join' },
  heightsFrom: { chapter: 'heights', section: 'measured-from' },
  betterHeights: { chapter: 'heights', section: 'better' },
  sight: { chapter: 'terrain', section: 'sight' },
  profile: { chapter: 'terrain', section: 'profile' },
  view: { chapter: 'terrain', section: 'view' },
  mapSheet: { chapter: 'sheets', section: 'import' },
  sheetPoints: { chapter: 'sheets', section: 'place' },
  studio: { chapter: 'studio', section: null },
  picture: { chapter: 'studio', section: 'picture' },
  print: { chapter: 'print', section: null },
} as const satisfies Readonly<Record<string, GuidePlace>>;

export type GuideLinkId = keyof typeof GUIDE_LINKS;

/** What a button in a chapter can start. */
export type GuideAction =
  | 'select'
  | 'distance'
  | 'bearing'
  | 'area'
  | 'rings'
  | 'text'
  | 'draw'
  | 'freehand'
  | 'marker'
  | 'sight'
  | 'profile'
  | 'view'
  | 'relief'
  | 'map-sheet'
  | 'open-pack'
  | 'new-pack'
  | 'better-heights'
  | 'projects'
  | 'studio'
  | 'picture'
  | 'print';

/** What a slice offers for an action. */
export interface GuideOffer {
  /** Null while it cannot be started, such as a terrain tool without a pack. */
  readonly run: (() => void) | null;
  /** The glyph of its button, so that a chapter shows the same one. */
  readonly icon?: ReactNode;
}

export interface GuideState {
  /** `side`: beside the map; `whole`: over the whole window. */
  readonly mode: 'closed' | 'side' | 'whole';
  /** What is read; null for the contents. It stays when the guide is closed. */
  readonly place: GuidePlace | null;
  /** What is read over a window that asked for it; null when nothing is. The rest stays as it was. */
  readonly over: GuidePlace | null;
  readonly offers: Readonly<Partial<Record<GuideAction, GuideOffer>>>;
}

export interface GuideDoor {
  readonly store: StoreApi<GuideState>;
  /** Opens the guide where it was left. */
  readonly open: () => void;
  /** Closes what lies over a window, else the guide. */
  readonly close: () => void;
  /** Shows a place, in the guide as it stands; beside the map if it was closed. */
  readonly goTo: (place: GuidePlace | null) => void;
  /** Opens a place over the window that asks for it. */
  readonly openOver: (place: GuidePlace) => void;
  readonly setMode: (mode: 'side' | 'whole') => void;
  /** Starts an action, with the map in sight again. Nothing over a window, which has to be closed first. */
  readonly start: (action: GuideAction) => void;
  /** Offers actions until the returned function is called. */
  readonly offer: (offers: GuideState['offers']) => () => void;
}

export function createGuideDoor(): GuideDoor {
  const store = createStore<GuideState>()(() => ({
    mode: 'closed',
    place: null,
    over: null,
    offers: {},
  }));
  const close = (): void => {
    if (store.getState().over === null) store.setState({ mode: 'closed' });
    else store.setState({ over: null });
  };
  return {
    store,
    close,
    open() {
      store.setState({ mode: 'side' });
    },
    goTo(place) {
      const { mode, over } = store.getState();
      if (over === null) store.setState({ place, mode: mode === 'closed' ? 'side' : mode });
      else if (place !== null) store.setState({ over: place });
    },
    openOver(place) {
      store.setState({ over: place });
    },
    setMode(mode) {
      store.setState({ mode });
    },
    start(action) {
      const { offers, mode, over } = store.getState();
      const run = offers[action]?.run ?? null;
      if (run === null || over !== null) return;
      if (mode !== 'whole') {
        run();
        return;
      }
      store.setState({ mode: 'side' });
      // Once the guide over the window is gone, which until then takes the focus back from the map.
      setTimeout(run);
    },
    offer(added) {
      store.setState(({ offers }) => ({ offers: { ...offers, ...added } }));
      return () => {
        // What another slice, or a later call, offers in its place stays.
        store.setState(({ offers }) => ({
          offers: Object.fromEntries(
            Object.entries(offers).filter(
              ([action, offer]) => added[action as GuideAction] !== offer,
            ),
          ),
        }));
      };
    },
  };
}
