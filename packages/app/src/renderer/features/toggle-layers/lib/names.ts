/**
 * What the layer groups are called.
 *
 * @remarks
 * Owns: the texts of each group, for its switch, its key and the list of the studio.
 * Does not own: the language, which the caller says.
 * Runs in: every runtime. No DOM.
 */
import type { ReferenceSystemId } from '@miltiadis/domain';
import type { TFunction } from 'i18next';

/** The groups that have a switch. */
export type SwitchedGroup =
  | 'imagery'
  | 'landcover'
  | 'water'
  | 'hillshade'
  | 'contours'
  | 'roads'
  | 'buildings'
  | 'labels'
  | 'mgrs-grid'
  | 'measure'
  | 'range-rings';

/** The texts of each switch, also for the short line of a key; a key is written out where it is used. */
export function textsOf(
  t: TFunction<'toggle-layers'>,
  system: ReferenceSystemId,
): Record<SwitchedGroup, { label: string; description?: string }> {
  // The grid's row is called for what it draws.
  const grids = {
    'wgs84-mgrs': { label: t('mgrsGrid.label'), description: t('mgrsGrid.description') },
    'ed50-mgrs': { label: t('ed50Grid.label'), description: t('ed50Grid.description') },
    'ggrs87-tm87': { label: t('greekGrid.label'), description: t('greekGrid.description') },
  };
  return {
    imagery: { label: t('imagery.label'), description: t('imagery.description') },
    hillshade: { label: t('hillshade.label'), description: t('hillshade.description') },
    contours: { label: t('contours.label'), description: t('contours.description') },
    landcover: { label: t('landcover.label'), description: t('landcover.description') },
    roads: { label: t('roads.label') },
    water: { label: t('water.label'), description: t('water.description') },
    buildings: { label: t('buildings.label') },
    labels: { label: t('labels.label'), description: t('labels.description') },
    'mgrs-grid': grids[system],
    measure: { label: t('measure.label') },
    'range-rings': { label: t('rangeRings.label') },
  };
}
