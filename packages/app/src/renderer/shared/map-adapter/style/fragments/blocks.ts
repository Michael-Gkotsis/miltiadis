/**
 * Style fragment of the estimated buildings and trees on raised ground: plain blocks and a tint on the ground that
 * the trees raise, which nobody takes for a survey (ADR-0094, ADR-0099).
 *
 * @remarks
 * Owns: the look of blocks and woods, the names of their source and layers, and which one is at a point.
 * Does not own: when they are drawn (`../build-style.ts`), their heights (the pack builder) or raising the ground
 * to the tops of the trees (`../../pmtiles/protocol.ts`).
 * Runs in: Electron renderer.
 *
 * They are a group of their own (`../group.ts`), so that they can fade in a video: the switch "Buildings and
 * trees in 3D" is theirs. Of a wood only the tint fades. MapLibre puts each block at the height of the ground under
 * its middle and lets its walls reach 10 m into the ground.
 */
import type {
  ExpressionSpecification,
  FillExtrusionLayerSpecification,
  FillLayerSpecification,
  LayerSpecification,
  Map as MapLibreMap,
} from 'maplibre-gl';
import { inGroup } from '../group.ts';
import type { MapPalette } from '../look.ts';

/** The source of the blocks, named after the key of their archive. */
export const BLOCK_SOURCE = 'objects';

/** What a block stands for. */
export type BlockKind = 'building' | 'trees';

/** What is known of a block. */
export interface Block {
  readonly kind: BlockKind;
  /** Above the ground under it. */
  readonly heightM: number;
  /** Where the height of a building came from; null for trees, whose heights a map of them gave. */
  readonly basis: 'withHeight' | 'withFloors' | 'withTypical' | null;
}

/** From the bottom to the top. Trees let the ground through, so that a path in a wood can be followed. */
const LOOKS = [
  { kind: 'trees', tiles: 'woods' },
  { kind: 'building', tiles: 'buildings' },
] as const satisfies readonly { kind: BlockKind; [name: string]: unknown }[];

const idOf = (kind: BlockKind): string => `block-${kind}`;

const BASES = ['withHeight', 'withFloors', 'withTypical'] as const;

/** The block in front at `point`, in CSS pixels from the corner of the map; null for none. */
export function blockAt(map: MapLibreMap, point: readonly [number, number]): Block | null {
  const layers = LOOKS.map(({ kind }) => idOf(kind)).filter((id) => map.getLayer(id) !== undefined);
  if (layers.length === 0) return null;
  const [found] = map.queryRenderedFeatures([...point], { layers });
  const heightM: unknown = found?.properties['height_m'];
  if (found === undefined || typeof heightM !== 'number') return null;
  const isBuilding = found.layer.id === idOf('building');
  return {
    kind: isBuilding ? 'building' : 'trees',
    heightM,
    basis: BASES.find((each) => each === found.properties['basis']) ?? null,
  };
}

/** The height of a block where the ground is raised to `times` its height: a house keeps its size beside a hill. */
const heightAt = (times: number): ExpressionSpecification => ['*', ['get', 'height_m'], times];

/** Raises the blocks of `map` with the ground, whose height changes without a new style; null for flat ground. */
export function raiseBlocks(map: MapLibreMap, times: number | null): void {
  for (const { kind } of LOOKS) {
    const id = idOf(kind);
    if (map.getLayer(id) === undefined) continue;
    map.setLayoutProperty(id, 'visibility', times === null ? 'none' : 'visible');
    // Woods are part of the ground, which is raised already.
    if (times === null || kind === 'trees') continue;
    // At once: MapLibre would come to it only after a while, and a picture is of this moment.
    map.setPaintProperty(id, 'fill-extrusion-height-transition', { duration: 0, delay: 0 });
    map.setPaintProperty(id, 'fill-extrusion-height', heightAt(times));
  }
}

/** The layers for an archive that has the layers `inTiles`, on ground that is raised to `times` its height. */
export function blockLayers(
  palette: MapPalette,
  inTiles: readonly string[],
  times: number,
): LayerSpecification[] {
  const woods: FillLayerSpecification = {
    id: idOf('trees'),
    type: 'fill',
    source: BLOCK_SOURCE,
    'source-layer': 'woods',
    paint: {
      'fill-color': palette['map-block-trees'],
      'fill-opacity': 0.45,
      // The pieces of a wood lie edge to edge, and smooth edges would draw a line between them.
      'fill-antialias': false,
    },
  };
  const buildings: FillExtrusionLayerSpecification = {
    id: idOf('building'),
    type: 'fill-extrusion',
    source: BLOCK_SOURCE,
    'source-layer': 'buildings',
    paint: {
      'fill-extrusion-color': palette['map-block-building'],
      'fill-extrusion-opacity': 1,
      'fill-extrusion-height': heightAt(times),
    },
  };
  const isThere = (layer: LayerSpecification): boolean =>
    'source-layer' in layer && inTiles.includes(layer['source-layer'] ?? '');
  return inGroup('blocks', [woods, buildings].filter(isThere));
}
