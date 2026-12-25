import { useEffect, useSyncExternalStore } from 'react';
import { foldsOf, type CardName } from '../model/folds.ts';

export interface Fold {
  readonly isFolded: boolean;
  readonly toggle: () => void;
}

/**
 * Whether a card is folded. It unfolds when it comes up, and when it is `asked` for anew: by its tool, or
 * for another kept one.
 */
export function useFold(
  map: object,
  card: CardName,
  isShown: boolean,
  asked: string | number | null,
): Fold {
  const folds = foldsOf(map);
  const isFolded = useSyncExternalStore(folds.store.subscribe, () =>
    folds.store.getState().folded.has(card),
  );
  useEffect(() => {
    if (isShown) folds.open(card);
  }, [folds, card, isShown]);
  useEffect(() => {
    if (asked !== null) folds.open(card);
  }, [folds, card, asked]);
  return {
    isFolded,
    toggle() {
      if (isFolded) folds.open(card);
      else folds.fold(card);
    },
  };
}
