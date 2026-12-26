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

export const hasEstimates = (manifest: PackManifest): boolean =>
  (manifest.analysisGrid?.objects ?? null) !== null;

/** The line for a map outside the window; none for a pack without estimates. */
export const estimateNotices = (i18n: I18n, manifest: PackManifest): readonly string[] =>
  hasEstimates(manifest) ? [i18n.t('estimated', { ns: 'terrain-pack' })] : [];
