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
import { formatMeasure } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { COLORS } from '@/shared/ui/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { SEEN_SWATCHES, SLOPE_CLASSES, VIEW_SWATCHES, type Swatch } from '../lib/looks.ts';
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
      ? { marginal: t('several.uncertain'), hidden: t('several.hidden') }
      : { marginal: t('along.uncertain'), hidden: t('along.hidden') };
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
    ...(['marginal', 'hidden'] as const).map((id, i) => ({
      id,
      look: VIEW_SWATCHES[id],
      label: rest[id],
      count: countAt(steps.length + i),
    })),
  ];
  const unknown = countAt(steps.length + 2);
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

/** The names of the classes of a view. */
export const viewLabels = (t: Words): Readonly<Record<keyof typeof VIEW_SWATCHES, string>> => ({
  seen: t('view.seen'),
  marginal: t('view.marginal'),
  hidden: t('view.hidden'),
  unknown: t('view.unknown'),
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

/** The colours of one answer on the map, explained on white paper. */
export interface ExplainedAnalysis {
  readonly title: string;
  /** What it was worked out over; null when nothing need be said. */
  readonly note: string | null;
  readonly rows: readonly { readonly look: Swatch; readonly label: string }[];
}

/** Of the map, the terrain service and the settings of a window. */
export interface AnalysisOnMap {
  /** What lies on the ground now, from the lowest. */
  readonly explained: (i18n: I18n) => readonly ExplainedAnalysis[];
  /** Hears when that may have changed. */
  readonly subscribe: (heard: () => void) => () => void;
}

/** On paper the ground that is not seen has the colour of the map, which a card has to lighten. */
const onPaper = (id: string, look: Swatch): Swatch =>
  id === 'hidden' ? { ...look, color: COLORS.dark['map-dead-ground'] } : look;

export function analysisOnMap(
  map: MapAdapter,
  terrain: TerrainClient,
  settings: Settings,
): AnalysisOnMap {
  const slopes = slopeLayerOf(map, terrain);
  const tools = terrainToolsOf(map, terrain, settings);
  const { overview } = areasOf(map, terrain, settings);
  return {
    explained(i18n) {
      const t = i18n.getFixedT(null, 'terrain-tools');
      const metres = (mm: number): string =>
        formatMeasure(i18n.language, mm / 1000, mm < 1000 ? 1 : 0);
      const { showDeadGround } = tools.settings.store.getState();
      const isDrawn = ({ id, count }: Pick<ClassRow, 'id' | 'count'>): boolean =>
        count > 0 && (id !== 'hidden' || showDeadGround);
      const rowsOf = (rows: readonly ClassRow[]): ExplainedAnalysis['rows'] =>
        rows.filter(isDrawn).map(({ id, look, label }) => ({ look: onPaper(id, look), label }));
      const found: ExplainedAnalysis[] = [];

      const { isOn, cellMm } = slopes.store.getState();
      if (isOn && cellMm !== null) {
        const note = t('slope.cells', { metres: metres(cellMm) });
        found.push({ title: t('slope.label'), note, rows: slopeRowsOf(t) });
      }
      const { view } = tools.store.getState();
      if (view !== null) {
        const labels = viewLabels(t);
        const rows = (['seen', 'marginal', 'hidden', 'unknown'] as const).map((id) => ({
          ...{ id, look: VIEW_SWATCHES[id], label: labels[id], count: view.counts[id] },
        }));
        const note = t('view.cells', { metres: metres(view.cellMm) });
        found.push({ title: t('view.title'), note, rows: rowsOf(rows) });
      }
      const state = overview.store.getState();
      if (state.answer !== null && state.open !== null) {
        found.push({
          title: state.open.kind === 'several' ? t('several.title') : t('along.short'),
          note: t('overview.cells', {
            metres: t('metres', { value: metres(state.answer.cellMm) }),
          }),
          rows: rowsOf(overviewRowsOf(t, state)),
        });
      }
      return found;
    },
    subscribe(heard) {
      const stops = [slopes.store, tools.store, overview.store].map(({ subscribe }) =>
        subscribe(heard),
      );
      return () => {
        for (const stop of stops) stop();
      };
    },
  };
}
