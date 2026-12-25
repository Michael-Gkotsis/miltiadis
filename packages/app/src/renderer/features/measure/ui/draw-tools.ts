import { useTranslation } from 'react-i18next';
import { useKeyOf } from '@/shared/lib/index.ts';
import type { MeasureKind } from '../model/kinds.ts';

/** A text is a measuring tool of the rail too, which has a key of its own. */
export type DrawKind = Exclude<MeasureKind, 'distance' | 'bearing' | 'area' | 'rings'>;

interface DrawTool {
  readonly label: string;
  readonly hint: string;
  readonly shortcut?: string | undefined;
}

/** What each drawing tool is called and what it is for. */
export function useDrawTools(): Readonly<Record<DrawKind, DrawTool>> {
  const { t } = useTranslation('drawing');
  const keyOf = useKeyOf();
  return {
    line: { label: t('tools.line'), hint: t('hints.line') },
    freehand: {
      label: t('tools.freehand'),
      hint: t('hints.freehand'),
      shortcut: keyOf('freehand'),
    },
    arrow: { label: t('tools.arrow'), hint: t('hints.arrow') },
    corridor: { label: t('tools.corridor'), hint: t('hints.corridor') },
    closed: { label: t('tools.closed'), hint: t('hints.closed') },
    'free-area': { label: t('tools.freeArea'), hint: t('hints.freeArea') },
    rectangle: { label: t('tools.rectangle'), hint: t('hints.rectangle') },
    circle: { label: t('tools.circle'), hint: t('hints.circle') },
    ellipse: { label: t('tools.ellipse'), hint: t('hints.ellipse') },
    sector: { label: t('tools.sector'), hint: t('hints.sector') },
    'wide-arrow': { label: t('tools.wideArrow'), hint: t('hints.wideArrow') },
    marker: { label: t('tools.marker'), hint: t('hints.marker'), shortcut: keyOf('marker') },
    text: { label: t('tools.text'), hint: t('hints.text'), shortcut: keyOf('text') },
    note: { label: t('tools.note'), hint: t('hints.note') },
  };
}
