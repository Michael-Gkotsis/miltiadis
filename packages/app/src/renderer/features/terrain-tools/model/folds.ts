/**
 * Which cards of the terrain tools are folded to one line (M2 plan, T37).
 *
 * @remarks
 * Owns: the folded ones, and that on a small screen the card that opens folds the others.
 * Does not own: which cards there are to show, or their look (`../ui`).
 * Runs in: Electron renderer.
 */
import { createStore, type StoreApi } from 'zustand/vanilla';

const ALL = ['path', 'section', 'view', 'overview', 'seenFrom'] as const;
export type CardName = (typeof ALL)[number];

export interface Folds {
  readonly store: StoreApi<{ readonly folded: ReadonlySet<CardName> }>;
  /** The card came up, was asked for or was unfolded. */
  readonly open: (card: CardName) => void;
  readonly fold: (card: CardName) => void;
}

/** `isSmall`: whether two open cards would hide too much of the map. */
export function createFolds(isSmall: () => boolean): Folds {
  const store = createStore<{ readonly folded: ReadonlySet<CardName> }>()(() => ({
    folded: new Set(),
  }));
  return {
    store,
    open(card) {
      const others = isSmall() ? [...ALL] : [...store.getState().folded];
      store.setState({ folded: new Set(others.filter((each) => each !== card)) });
    },
    fold(card) {
      store.setState({ folded: new Set([...store.getState().folded, card]) });
    },
  };
}

/** Below this, in CSS pixels, two open cards take about half of the map. */
const ROOMY = { width: 1600, height: 900 };

const folds = new WeakMap<object, Folds>();

/** The folds of the cards over one map. */
export function foldsOf(map: object): Folds {
  let found = folds.get(map);
  if (found === undefined) {
    found = createFolds(() => window.innerWidth < ROOMY.width || window.innerHeight < ROOMY.height);
    folds.set(map, found);
  }
  return found;
}
