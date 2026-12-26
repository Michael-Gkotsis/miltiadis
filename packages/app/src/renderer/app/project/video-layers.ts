/**
 * The layers of the map that a video can have steps of, as the studio lists them (M2 plan 1.11, T105).
 *
 * @remarks
 * Owns: which of them the open pack and the project have, their names and their order.
 * Does not own: how much of one is there at a moment (`features/toggle-layers`, `features/terrain-tools`) or
 * the list (`features/studio`).
 * Runs in: Electron renderer.
 */
import type { PackManifest, ReferenceSystemId } from '@miltiadis/domain';
import type { i18n as I18n } from 'i18next';
import { SLOPES_THING } from '@/features/terrain-tools/index.ts';
import { textsOf, VIDEO_LAYERS } from '@/features/toggle-layers/index.ts';

type VideoLayer = (typeof VIDEO_LAYERS)[number] | typeof SLOPES_THING.layer;

export interface LayersOf {
  readonly manifest: PackManifest | undefined;
  readonly system: ReferenceSystemId;
  /** Whether a map sheet is on the map. */
  readonly hasSheets: boolean;
  /** Whether the map in 3D is to show buildings and trees. */
  readonly hasObjects: boolean;
}

/** From the ground up. */
export function videoLayers(
  { manifest, system, hasSheets, hasObjects }: LayersOf,
  i18n: I18n,
): readonly { readonly layer: VideoLayer; readonly name: string }[] {
  const has = (key: string): boolean =>
    manifest?.layers.some((layer) => layer.key === key) === true;
  const hasHeights = manifest?.analysisGrid?.layers.some(({ key }) => key === 'elevation') === true;
  /** The layers that are not always there. */
  const there: Partial<Record<VideoLayer, boolean>> = {
    imagery: has('imagery'),
    slopes: hasHeights,
    sheets: hasSheets,
    // A measured surface raises the ground itself, which cannot fade.
    blocks: hasObjects && has('objects') && !has('surface'),
  };
  const t = i18n.getFixedT(null, 'toggle-layers');
  const texts = textsOf(t, system);
  const nameOf = (layer: VideoLayer): string => {
    if (layer === 'slopes') return i18n.getFixedT(null, 'terrain-tools')('slope.label');
    if (layer === 'sheets') return i18n.getFixedT(null, 'map-sheets')('title');
    return layer === 'blocks' ? t('objects.label') : texts[layer].label;
  };
  // The analysis lies over the ground and under the contours.
  const at = VIDEO_LAYERS.indexOf('contours');
  const all = [...VIDEO_LAYERS.slice(0, at), SLOPES_THING.layer, ...VIDEO_LAYERS.slice(at)];
  return all
    .filter((layer) => there[layer] !== false)
    .map((layer) => ({ layer, name: nameOf(layer) }));
}
