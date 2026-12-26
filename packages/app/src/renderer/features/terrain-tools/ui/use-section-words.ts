/**
 * The words of a section and what its chart is marked with (M2 plan, T60).
 *
 * @remarks
 * Owns: the sentences on the scale, the classes of slope, the chosen part and the place that is read, for
 * the screen and for a saved picture alike.
 * Does not own: the figures (`../lib/`) or the messages (`shared/i18n`).
 * Runs in: Electron renderer.
 */
import type { Settings } from '@miltiadis/domain';
import { useMemo, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { Heights } from '@/entities/height-origin/index.ts';
import { useKindWord } from '@/entities/ground/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import { formatMeasure, positionText } from '@/shared/lib/index.ts';
import type { ColorToken } from '@/shared/ui/index.ts';
import { gradeLengthsOf, partFiguresOf, type GradeClass } from '../lib/grade.ts';
import { groundAt } from '../lib/ground-runs.ts';
import { lengthText } from '../lib/length-text.ts';
import { SLOPE_CLASSES } from '../lib/looks.ts';
import { GRADE_WIDTHS, type SectionMarks } from '../lib/paint-section.ts';
import { distanceMmAt } from '../lib/section.ts';
import { useLength, useMetres } from './use-metres.ts';
import type { SectionViewState } from './use-section-view.ts';

export interface LegendEntry {
  readonly id: GradeClass;
  readonly color: ColorToken;
  /** Of the line in the chart. UNITS: CSS pixels. */
  readonly width: number;
  readonly text: string;
}

export interface SectionWords {
  readonly marks: Omit<SectionMarks, 'cursor'> | null;
  /** How heights are drawn against lengths; empty while no chart is on the screen. */
  readonly scale: string;
  readonly scaleOf: (stretch: number) => string;
  /** Empty while the slopes are not shown. */
  readonly legend: readonly LegendEntry[];
  readonly part: { readonly main: string; readonly detail: string } | null;
  /** What is at the place that is read. */
  readonly read: string | null;
}

const FLAT_COLOR: ColorToken = 'ink-2';
/** Stretched less than this, both are drawn alike as far as the eye can tell. */
const ALIKE = 0.05;

export function useSectionWords(
  view: SectionViewState,
  heights: Heights,
  settings: Settings,
): SectionWords {
  const { t, i18n } = useTranslation('terrain-tools');
  const metres = useMetres();
  const kindWord = useKindWord();
  const lengthOf = useLength();
  const locale = i18n.language;
  const { store } = mapSettingsOf(settings);
  const { system } = useSyncExternalStore(store.subscribe, store.getState);
  const { shown, grades, hasSlopes, part, runs, cursor, stretch } = view;

  const marks = useMemo(
    () =>
      shown === null
        ? null
        : {
            metres: (value: number) => lengthText(t, locale, value),
            heights,
            along: shown.along,
            part,
            runs,
            grades: hasSlopes ? grades : null,
            kind: kindWord,
          },
    [shown, t, locale, heights, kindWord, part, runs, hasSlopes, grades],
  );
  const scaleOf = (times: number): string =>
    Math.abs(times - 1) < ALIKE
      ? t('scale.alike')
      : t('scale.stretched', { times: formatMeasure(locale, times, times < 9.95 ? 1 : 0) });
  const scale = stretch === null ? '' : scaleOf(stretch);
  if (shown === null) return { marks, scaleOf, scale, legend: [], part: null, read: null };

  const { section, placeAt } = shown;
  const last = section.groundMm.length - 1;

  const lengths = gradeLengthsOf(section, grades);
  const legend: LegendEntry[] = hasSlopes
    ? [
        {
          id: 'flat',
          color: FLAT_COLOR,
          width: GRADE_WIDTHS.flat,
          text: t('grades.under', { to: SLOPE_CLASSES[0].fromDeg, length: lengthOf(lengths.flat) }),
        },
        ...SLOPE_CLASSES.map(({ id, color, fromDeg: from, toDeg: to }) => ({
          id,
          color,
          width: GRADE_WIDTHS[id],
          text:
            to === null
              ? t('grades.over', { from, length: lengthOf(lengths[id]) })
              : t('grades.between', { from, to, length: lengthOf(lengths[id]) }),
        })),
      ]
    : [];

  const partWords = (): SectionWords['part'] => {
    if (part === null) return null;
    const [from, to] = [Math.round(part[0] * last), Math.round(part[1] * last)];
    const { lengthMm, riseMm, percent, degrees } = partFiguresOf(section, from, to);
    const length = lengthOf(lengthMm);
    if (riseMm === null) return { main: t('part.unknown', { length }), detail: t('part.how') };
    const height = metres(Math.abs(riseMm));
    const isLevel = Math.round(Math.abs(riseMm) / 1000) === 0;
    const slope = {
      percent: formatMeasure(locale, Math.abs(percent)),
      degrees: formatMeasure(locale, Math.abs(degrees)),
    };
    const average = riseMm > 0 ? t('part.up', slope) : t('part.down', slope);
    return {
      main: isLevel
        ? t('part.level', { length })
        : riseMm > 0
          ? t('part.higher', { length, height })
          : t('part.lower', { length, height }),
      detail: `${isLevel ? '' : `${average} `}${t('part.how')}`,
    };
  };

  const readWords = (): string | null => {
    if (cursor === null) return null;
    const mm = section.groundMm[cursor] ?? null;
    const degrees = grades[Math.min(cursor, grades.length - 1)] ?? null;
    const slope = degrees === null ? null : formatMeasure(locale, Math.abs(degrees));
    const kind = groundAt(runs, cursor / last);
    const place = placeAt(cursor / last);
    const object = section.objects?.[cursor] ?? null;
    const high = object === null ? '' : metres(object.heightMm);
    return [
      t('line.cursor', {
        distance: metres(distanceMmAt(section, cursor)),
        ground: mm === null ? '—' : heights.full(mm, 1),
      }),
      object === null
        ? null
        : {
            building: t('line.building', { height: high }),
            trees: t('line.treesHigh', { height: high }),
            either: t('line.either', { height: high }),
          }[object.kind],
      slope === null || degrees === null
        ? null
        : slope === '0'
          ? t('grades.level')
          : degrees > 0
            ? t('grades.up', { degrees: slope })
            : t('grades.down', { degrees: slope }),
      kind == null ? null : kindWord(kind),
      place === null ? null : positionText(system, place, 5).text,
    ]
      .filter((each) => each !== null)
      .join(' · ');
  };
  return { marks, scaleOf, scale, legend, part: partWords(), read: readWords() };
}
