/**
 * The classes of the answers on the map in words, for the cards and for what is printed.
 *
 * @remarks
 * Owns: which classes an answer shows, with their looks and names.
 * Does not own: the looks (`../lib/looks.ts`), the answers, or where the words stand (`../ui`, and the
 * printed map, to which `app/` hands `explainedAnalysis`).
 * Runs in: Electron renderer.
 */
import type { Settings } from '@miltiadis/domain';
import type { i18n as I18n, TFunction } from 'i18next';
import { strengthsOf } from '@/shared/config/index.ts';
import { formatMeasure } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { colorsOf } from '@/shared/ui/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { ALPHAS, SEEN_SWATCHES, SLOPE_CLASSES, VIEW_SWATCHES, type Swatch } from '../lib/looks.ts';
import { SEEN_CLASSES, type SeenClass } from '../lib/seen-runs.ts';
import type { SeenStep } from '../lib/seen-steps.ts';
import { areasOf } from './areas.ts';
import type { OverviewState } from './overview.ts';
import { slopeLayerOf } from './slope-layer.ts';
import { terrainToolsOf } from './terrain-tools.ts';

type Words = TFunction<'terrain-tools'>;

export interface ClassRow {
  readonly id: string;
  readonly look: Swatch;
  readonly label: string;
  /** Cells of the class. */
  readonly count: number;
}

/** Where the counts of these classes stand behind those of the steps. */
const PLACE_OF = { marginal: 0, hidden: 1, unknown: 2, probablyHidden: 3 } as const;

/** The classes of an answer, the most places first. */
export function overviewRowsOf(
  t: Words,
  { open, answer }: Pick<OverviewState, 'open' | 'answer'>,
): readonly ClassRow[] {
  if (answer === null || open === null) return [];
  // A key is written out where it is used.
  const labels: Readonly<Record<SeenStep['id'], string>> = {
    one: t('several.one'),
    two: t('several.two'),
    more: t('several.more'),
    some: t('along.some'),
    tenth: t('along.tenth'),
    quarter: t('along.quarter'),
    half: t('along.half'),
  };
  const rest =
    open.kind === 'several'
      ? {
          marginal: t('several.uncertain'),
          probablyHidden: t('several.probablyHidden'),
          hidden: t('several.hidden'),
        }
      : {
          marginal: t('along.uncertain'),
          probablyHidden: t('along.probablyHidden'),
          hidden: t('along.hidden'),
        };
  const { steps, counts } = answer;
  const countAt = (index: number): number => counts[index] ?? 0;
  const rows = [
    ...steps
      .map(({ id, shade }, i) => ({
        id,
        look: SEEN_SWATCHES[shade],
        label: labels[id],
        count: countAt(i),
      }))
      .reverse(),
    ...(['marginal', 'hidden', 'probablyHidden'] as const)
      .map((id) => ({
        id,
        look: VIEW_SWATCHES[id],
        label: rest[id],
        count: countAt(steps.length + PLACE_OF[id]),
      }))
      // Only a pack with estimates has such cells.
      .filter(({ id, count }) => id !== 'probablyHidden' || count > 0),
  ];
  const unknown = countAt(steps.length + PLACE_OF.unknown);
  return unknown === 0
    ? rows
    : [
        ...rows,
        {
          id: 'unknown',
          look: VIEW_SWATCHES.unknown,
          label: open.kind === 'several' ? t('several.unknown') : t('along.unknown'),
          count: unknown,
        },
      ];
}

/** The classes of a view, as a legend lists them. */
export const VIEW_ROWS = ['seen', 'marginal', 'hidden', 'probablyHidden', 'unknown'] as const;

/** The names of the classes of a view. */
export const viewLabels = (t: Words): Readonly<Record<keyof typeof VIEW_SWATCHES, string>> => ({
  seen: t('view.seen'),
  marginal: t('view.marginal'),
  hidden: t('view.hidden'),
  probablyHidden: t('view.probablyHidden'),
  unknown: t('view.unknown'),
});

/** The parts of a drawn line that are seen from a place. */
export const LINE_LOOKS = {
  seen: VIEW_SWATCHES.seen,
  uncertain: VIEW_SWATCHES.marginal,
  probablyHidden: VIEW_SWATCHES.probablyHidden,
  hidden: VIEW_SWATCHES.hidden,
  unknown: VIEW_SWATCHES.unknown,
} as const satisfies Readonly<Record<SeenClass, Swatch>>;
export const lineLabels = (t: Words): Readonly<Record<SeenClass, string>> => ({
  seen: t('seenFrom.seen'),
  uncertain: t('seenFrom.uncertain'),
  probablyHidden: t('seenFrom.probablyHidden'),
  hidden: t('seenFrom.hidden'),
  unknown: t('seenFrom.unknown'),
});

/** The names of the drawn classes of slope, with their looks. */
export const slopeRowsOf = (t: Words): readonly Omit<ClassRow, 'count'>[] =>
  SLOPE_CLASSES.map(({ id, fromDeg, toDeg, color }) => ({
    id,
    look: { color, pattern: 'solid' },
    label:
      toDeg === null
        ? t('slope.over', { from: fromDeg })
        : t('slope.between', { from: fromDeg, to: toDeg }),
  }));

/** A colour as it is, since paper does not follow the look. */
export interface PaperSwatch {
  readonly color: string;
  readonly pattern: Swatch['pattern'];
  readonly opacity: number;
}

/** The colours of one answer on the map, explained on white paper. */
export interface ExplainedAnalysis {
  readonly title: string;
  /** What it was worked out over; null when nothing need be said. */
  readonly note: string | null;
  /** It colours a drawn line, not the ground. */
  readonly isOfLine: boolean;
  readonly rows: readonly { readonly look: PaperSwatch; readonly label: string }[];
}

/** Of the map, the terrain service and the settings of a window. */
export interface AnalysisOnMap {
  /** What is on the map now, from the lowest. */
  readonly explained: (i18n: I18n) => readonly ExplainedAnalysis[];
  /** Hears when that may have changed. */
  readonly subscribe: (heard: () => void) => () => void;
  /** Resolves once nothing is being worked out: slopes for the view as it is now, and the answers. */
  readonly settled: () => Promise<void>;
}

/** The strength, in percent, at which a colour is as strong as it was designed. */
const DESIGNED = 60;
/** Paper has the usual colours, whatever the look of the window (ADR-0084). */
const usual = colorsOf('dark');
const isOfHidden = (id: string): boolean => id === 'hidden' || id === 'probablyHidden';
/** On paper the ground that is not seen has the colour of the map, which a card has to lighten. */
const onPaper = (id: string, look: Swatch, opacity: number): PaperSwatch => ({
  pattern: look.pattern,
  color: usual[isOfHidden(id) ? 'map-dead-ground' : look.color],
  opacity: Math.min(1, opacity),
});
/** Of a class of what is seen, as the map draws it. */
const alphaOf = (id: string): number =>
  id in ALPHAS ? ALPHAS[id as keyof typeof ALPHAS] : ALPHAS.several;

export function analysisOnMap(
  map: MapAdapter,
  terrain: TerrainClient,
  settings: Settings,
): AnalysisOnMap {
  const slopes = slopeLayerOf(map, terrain);
  const tools = terrainToolsOf(map, terrain, settings);
  const { overview, seenFrom } = areasOf(map, terrain, settings);
  const strengths = strengthsOf(settings);
  return {
    explained(i18n) {
      const t = i18n.getFixedT(null, 'terrain-tools');
      const metres = (mm: number): string =>
        formatMeasure(i18n.language, mm / 1000, mm < 1000 ? 1 : 0);
      const strength = strengths.store.getState();
      const { showDeadGround } = tools.settings.store.getState();
      const isDrawn = ({ id, count }: Pick<ClassRow, 'id' | 'count'>): boolean =>
        count > 0 && (!isOfHidden(id) || showDeadGround);
      const rowsOf = (rows: readonly ClassRow[]): ExplainedAnalysis['rows'] =>
        rows.filter(isDrawn).map(({ id, look, label }) => ({
          look: onPaper(id, look, (alphaOf(id) * strength.viewshed) / DESIGNED),
          label,
        }));
      const found: ExplainedAnalysis[] = [];

      const { isOn, cellMm } = slopes.store.getState();
      if (isOn && cellMm !== null) {
        const note = t('slope.cells', { metres: metres(cellMm) });
        const rows = slopeRowsOf(t).map(({ id, look, label }, i) => ({
          look: onPaper(id, look, ((SLOPE_CLASSES[i]?.alpha ?? 1) * strength.slopes) / DESIGNED),
          label,
        }));
        found.push({ title: t('slope.label'), note, isOfLine: false, rows });
      }
      const { view } = tools.store.getState();
      if (view !== null) {
        const labels = viewLabels(t);
        const rows = VIEW_ROWS.map((id) => ({
          id,
          look: VIEW_SWATCHES[id],
          label: labels[id],
          count: view.counts[id],
        }));
        const note = t('view.from', { metres: metres(view.cellMm) });
        found.push({ title: t('view.title'), note, isOfLine: false, rows: rowsOf(rows) });
      }
      const state = overview.store.getState();
      if (state.answer !== null && state.open !== null) {
        found.push({
          title: state.open.kind === 'several' ? t('several.title') : t('along.short'),
          note: t('overview.cells', {
            metres: t('metres', { value: metres(state.answer.cellMm) }),
          }),
          isOfLine: false,
          rows: rowsOf(overviewRowsOf(t, state)),
        });
      }
      const { answer } = seenFrom.store.getState();
      if (answer !== null) {
        const labels = lineLabels(t);
        const isThere = (each: SeenClass): boolean => answer.runs.some((run) => run.class === each);
        const rows = SEEN_CLASSES.filter(isThere).map((id) => ({
          look: onPaper(id, LINE_LOOKS[id], 1),
          label: labels[id],
        }));
        found.push({ title: t('seenFrom.short'), note: null, isOfLine: true, rows });
      }
      return found;
    },
    subscribe(heard) {
      const stops = [
        slopes.store.subscribe(heard),
        tools.store.subscribe(heard),
        overview.store.subscribe(heard),
        seenFrom.store.subscribe(heard),
        strengths.store.subscribe(heard),
      ];
      return () => {
        for (const stop of stops) stop();
      };
    },
    async settled() {
      await Promise.all([slopes, tools, overview, seenFrom].map(({ settled }) => settled()));
    },
  };
}
