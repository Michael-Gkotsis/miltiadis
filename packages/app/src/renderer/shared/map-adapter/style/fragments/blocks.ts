/**
 * Style fragment of the estimated buildings and trees on raised ground: plain blocks, which nobody takes for
 * a survey (ADR-0094).
 *
 * @remarks
 * Owns: the look of the blocks, the names of their source and layers, and which one is at a point.
 * Does not own: when they are drawn (`../build-style.ts`) or their heights (the pack builder).
 * Runs in: Electron renderer.
 *
 * The blocks are a group of their own (`../group.ts`), so that they can fade in a video: the switch "Buildings and trees in 3D" is theirs. MapLibre puts each
 * at the height of the ground under its middle and lets its walls reach 10 m into the ground.
 */
import type {
  ExpressionSpecification,
  FillExtrusionLayerSpecification,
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
  { kind: 'trees', tiles: 'woods', color: 'map-block-trees', opacity: 0.55 },
  { kind: 'building', tiles: 'buildings', color: 'map-block-building', opacity: 1 },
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
    if (times === null) continue;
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
): FillExtrusionLayerSpecification[] {
  const layers = LOOKS.filter(({ tiles }) => inTiles.includes(tiles)).map(
    ({ kind, tiles, color, opacity }): FillExtrusionLayerSpecification => ({
      id: idOf(kind),
      type: 'fill-extrusion',
      source: BLOCK_SOURCE,
      'source-layer': tiles,
      paint: {
        'fill-extrusion-color': palette[color],
        'fill-extrusion-opacity': opacity,
        'fill-extrusion-height': heightAt(times),
      },
    }),
  );
  return inGroup('blocks', layers);
}
