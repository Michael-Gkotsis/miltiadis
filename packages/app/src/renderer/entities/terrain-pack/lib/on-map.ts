/**
 * What the packs on the map have together: their ground and whom they credit.
 *
 * @remarks
 * Owns: whether a place lies on one of them, and the credits of all, each once.
 * Does not own: whether a pack knows a height at a place, or how credits are shown.
 * Runs in: Electron renderer, without the DOM.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { PackState } from '../model/pack-store.ts';
import { isOnPack } from './is-on-pack.ts';

/** Whether `at` lies on a pack that is drawn. Without a pack nothing is outside. */
export const isOnMap = ({ pack, beside }: PackState, at: Geodetic): boolean =>
  pack === null || [pack, ...beside].some(({ manifest }) => isOnPack(manifest, at));

/** The credits of everything that is drawn, those of the open pack first. */
export function creditsOf({ pack, patches, beside, overview }: PackState): readonly string[] {
  const all = [
    pack?.manifest.attribution ?? '',
    ...patches.map(({ source }) => source.attribution),
    ...beside.map(({ manifest }) => manifest.attribution),
    overview?.manifest.attribution ?? '',
  ];
  return [...new Set(all)].filter((each) => each !== '');
}
