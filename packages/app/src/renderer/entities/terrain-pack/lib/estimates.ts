/**
 * What a pack says of the buildings and trees whose heights nobody measured (ADR-0094).
 *
 * @remarks
 * Owns: whether there are such, and the line that stands with every map that uses them.
 * Does not own: the counts (`@miltiadis/domain`) or where the line stands.
 * Runs in: Electron renderer.
 */
import type { PackManifest } from '@miltiadis/domain';
import type { i18n as I18n } from 'i18next';
import type { PackState } from '../model/pack-store.ts';

export const hasEstimates = (manifest: PackManifest): boolean =>
  (manifest.analysisGrid?.objects ?? null) !== null;

/** Whether a pack on the map has such, the open one or one beside it. */
export const areEstimatesOnMap = ({ pack, beside }: PackState): boolean =>
  [...(pack === null ? [] : [pack]), ...beside].some(({ manifest }) => hasEstimates(manifest));

/** The line for a map outside the window; none when no pack on the map has estimates. */
export const estimateNotices = (i18n: I18n, packs: PackState): readonly string[] =>
  areEstimatesOnMap(packs) ? [i18n.t('estimated', { ns: 'terrain-pack' })] : [];
