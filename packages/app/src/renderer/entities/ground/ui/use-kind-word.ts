import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { GroundKind } from '../lib/ground-kinds.ts';
import { kindWord } from '../lib/ground-words.ts';

/** What each kind of ground is called, in the language of the window. */
export function useKindWord(): (kind: GroundKind) => string {
  const { t } = useTranslation('ground');
  return useCallback((kind) => kindWord(t, kind), [t]);
}
