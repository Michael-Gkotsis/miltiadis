import type { ReactNode } from 'react';
import { createStore, type StoreApi } from 'zustand/vanilla';

/** The chapters, in the order in which they are read. Each is a file of `features/guide/chapters`. */
export const GUIDE_CHAPTERS = [
  'first-steps',
  'screen',
  'move',
  'draw',
  'terrain',
  'projects',
  'pack',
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
  heightsFrom: { chapter: 'heights', section: 'measured-from' },
  betterHeights: { chapter: 'heights', section: 'better' },
  sight: { chapter: 'terrain', section: 'sight' },
  profile: { chapter: 'terrain', section: 'profile' },
  view: { chapter: 'terrain', section: 'view' },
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
  | 'sight'
  | 'profile'
  | 'view'
  | 'open-pack'
  | 'new-pack'
  | 'better-heights'
  | 'projects';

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
  /** The guide lies over a window, which is there again when it closes. */
  readonly isOverWindow: boolean;
  readonly offers: Readonly<Partial<Record<GuideAction, GuideOffer>>>;
}

export interface GuideDoor {
  readonly store: StoreApi<GuideState>;
  /** Opens the guide where it was left. */
  readonly open: () => void;
  readonly close: () => void;
  /** Shows a place, in the guide as it stands; beside the map if it was closed. */
  readonly goTo: (place: GuidePlace | null) => void;
  /** Opens a place over the window that asks for it. */
  readonly openOver: (place: GuidePlace) => void;
  readonly setMode: (mode: 'side' | 'whole') => void;
  /** Starts an action, with the map in sight again. */
  readonly start: (action: GuideAction) => void;
  /** Offers actions until the returned function is called. */
  readonly offer: (offers: GuideState['offers']) => () => void;
}

export function createGuideDoor(): GuideDoor {
  const store = createStore<GuideState>()(() => ({
    mode: 'closed',
    place: null,
    isOverWindow: false,
    offers: {},
  }));
  const close = (): void => {
    store.setState({ mode: 'closed', isOverWindow: false });
  };
  return {
    store,
    close,
    open() {
      store.setState({ mode: 'side' });
    },
    goTo(place) {
      const { mode } = store.getState();
      store.setState({ place, mode: mode === 'closed' ? 'side' : mode });
    },
    openOver(place) {
      store.setState({ place, mode: 'whole', isOverWindow: true });
    },
    setMode(mode) {
      store.setState({ mode });
    },
    start(action) {
      const { offers, mode, isOverWindow } = store.getState();
      const run = offers[action]?.run ?? null;
      if (run === null) return;
      if (isOverWindow) close();
      else if (mode === 'whole') store.setState({ mode: 'side' });
      run();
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
