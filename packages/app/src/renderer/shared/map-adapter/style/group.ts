/**
 * How a style layer says which layer group it belongs to (M1 plan 7.2).
 *
 * @remarks
 * Owns: the metadata key and `inGroup`, which every fragment wraps its layers in; `MapGroupId`, the groups with
 * those that have no place among the settings of the layers.
 * Does not own: the groups and their order (`LAYER_GROUP_IDS`, `@miltiadis/domain`).
 * Runs in: Electron renderer.
 */
import type { LayerGroupId } from '@miltiadis/domain';
import type { LayerSpecification } from 'maplibre-gl';

/**
 * A group of layers on the map. `sheets` are the map sheets of the planner, each shown by the project; `blocks`
 * the estimated buildings and trees on raised ground, which have a switch of their own.
 */
export type MapGroupId = LayerGroupId | 'sheets' | 'blocks';

const GROUP = 'miltiadis:group';

/** `layers` as members of `group`. */
export function inGroup<Layer extends LayerSpecification>(
  group: MapGroupId,
  layers: Layer[],
): Layer[] {
  return layers.map((layer) => ({ ...layer, metadata: { [GROUP]: group } }));
}

/** The group of a layer, or `undefined` for one that is always shown. */
export function groupOf(layer: { readonly metadata?: unknown }): MapGroupId | undefined {
  // SAFETY: `inGroup` is the only writer of the key.
  return (layer.metadata as Record<string, MapGroupId> | undefined)?.[GROUP];
}
