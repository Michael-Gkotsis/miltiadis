import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { nameWordsOf, type NameWords } from '../lib/names.ts';

/** The usual names in the words of the language. */
export function useNames(): NameWords {
  const { t } = useTranslation('terrain-tools');
  return useMemo(() => nameWordsOf(t), [t]);
}
