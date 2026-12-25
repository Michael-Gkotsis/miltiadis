import { useTranslation } from 'react-i18next';
import { useKeymap, useKeyOf } from '@/shared/lib/index.ts';
import type { MeasureKind } from '../model/kinds.ts';

/** A text is drawn as the measuring tools do, and has a key of its own. */
export type DrawKind = Exclude<MeasureKind, 'distance' | 'bearing' | 'area' | 'rings'>;

interface DrawTool {
  readonly label: string;
  readonly hint: string;
  /** The key that chooses it without the card. */
  readonly ownKey?: string | undefined;
  /** What the tooltip says: that key, else the one that opens the card and the letter after it. */
  readonly shortcut?: string | undefined;
  /** The letter that chooses it while the card is open; undefined while single letters are off. */
  readonly letter?: string | undefined;
}

/** The letters of the card, by their place on the keyboard; those of `docs/design/keys.md`. */
const LETTERS: Readonly<Record<DrawKind, string>> = {
  line: 'L',
  freehand: 'Q',
  arrow: 'A',
  corridor: 'K',
  closed: 'P',
  'free-area': 'F',
  rectangle: 'R',
  circle: 'C',
  ellipse: 'E',
  sector: 'S',
  'wide-arrow': 'W',
  marker: 'M',
  text: 'T',
  note: 'N',
};

/** The tool whose letter is on the key `code`, such as `KeyL`. */
export const kindOnKey = (code: string): DrawKind | undefined => {
  // SAFETY: the keys of a record of these names.
  const kinds = Object.keys(LETTERS) as DrawKind[];
  return kinds.find((kind) => `Key${LETTERS[kind]}` === code);
};

/** What each drawing tool is called and what it is for. */
export function useDrawTools(): Readonly<Record<DrawKind, DrawTool>> {
  const { t } = useTranslation('drawing');
  const keyOf = useKeyOf();
  const { hasLetters } = useKeymap();
  const tools: Readonly<Record<DrawKind, DrawTool>> = {
    line: { label: t('tools.line'), hint: t('hints.line') },
    freehand: {
      label: t('tools.freehand'),
      hint: t('hints.freehand'),
      ownKey: keyOf('freehand'),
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
    marker: { label: t('tools.marker'), hint: t('hints.marker'), ownKey: keyOf('marker') },
    text: { label: t('tools.text'), hint: t('hints.text'), ownKey: keyOf('text') },
    note: { label: t('tools.note'), hint: t('hints.note') },
  };
  const draw = keyOf('draw');
  // SAFETY: one entry for each tool of `tools`.
  return Object.fromEntries(
    Object.entries(tools).map(([name, tool]) => {
      const letter = hasLetters ? LETTERS[name as DrawKind] : undefined;
      const inCard = draw === undefined || letter === undefined ? undefined : `${draw}, ${letter}`;
      return [name, { ...tool, shortcut: tool.ownKey ?? inCard, letter }];
    }),
  ) as Record<DrawKind, DrawTool>;
}
