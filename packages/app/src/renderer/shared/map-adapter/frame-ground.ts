/**
 * The packs on the map as its tiles are read (M16 plan T03).
 *
 * @remarks
 * Owns: `TooManyPacksError`; a pack with its frame as ground, made once for each opening, and the archives of several packs seen as one.
 * Does not own: the frame as ground (`@miltiadis/domain/tiles`) or the cover outside
 * (`style/fragments/frame.ts`).
 * Runs in: Electron renderer. Pure.
 */
import type { OverviewManifest, PackLayer, PackManifest } from '@miltiadis/domain';
import { boxGround, frameGround } from '@miltiadis/domain/tiles';
import { layerOf, type TileLayer } from './pmtiles/pack-ground.ts';
import type { TilePack } from './pmtiles/protocol.ts';
import type { BaseOverview, BasePack } from './style/build-style.ts';

/** One map cannot have all the packs that several views need between them. */
export class TooManyPacksError extends Error {
  override readonly name = 'TooManyPacksError';
}

/** What gives the map its ground: the packs and, after them all, an overview. */
export type GroundOnMap = BasePack | BaseOverview;

const packs = new WeakMap<PackManifest | OverviewManifest, TilePack>();

/** A pack as its tiles are read; the same for the same opening. */
export function tilePackOf({ mountId, manifest }: GroundOnMap): TilePack {
  const known = packs.get(manifest);
  if (known?.mountId === mountId) return known;
  const pack = {
    mountId,
    opening: manifest,
    // What is not drawn is not read either: woods on a measured surface would stand on its trees.
    layers: manifest.layers.filter(({ key }) => key !== 'objects' || hasFreeBlocks({ manifest })),
    ...(manifest.kind === 'overview-pack'
      ? { frame: boxGround(manifest.extentE7), hasMixedPhotos: false, isOverview: true }
      : {
          frame: frameGround(manifest),
          hasMixedPhotos: manifest.joinedFrom.length > 0,
          isOverview: false,
        }),
  };
  packs.set(manifest, pack);
  return pack;
}

/** One layer of all packs on the map: as deep as the deepest. */
export interface Archive extends Pick<PackLayer, 'minZoom' | 'maxZoom' | 'tileSizePx'> {
  readonly key: TileLayer;
  /** The layers in its vector tiles. */
  readonly vectorLayers: readonly string[];
}

const isSurface = ({ key }: PackLayer): boolean => key === 'surface';
const KEYS = [
  'basemap',
  'contours',
  'elevation',
  'imagery',
  'objects',
  'raised',
  'relief',
] as const;

/** The ground with woods on it is made as deep as this, however coarse its heights are: a pixel is some 3 m. */
const WOODS_ZOOM = 14;

/**
 * Whether the blocks of a pack may be drawn. A measured surface raises the map itself, and blocks on it would show
 * each house twice. Joining keeps the two apart, so a joined pack may have both.
 */
const hasFreeBlocks = ({ manifest }: Pick<GroundOnMap, 'manifest'>): boolean =>
  !manifest.layers.some(isSurface) ||
  (manifest.kind === 'terrain-pack' && manifest.joinedFrom.length > 0);

/** Whether any of `on` gives the map in 3D estimated buildings or trees. */
export const haveBlocks = (on: readonly Pick<GroundOnMap, 'manifest'>[]): boolean =>
  on.some(
    (each) => hasFreeBlocks(each) && each.manifest.layers.some(({ key }) => key === 'objects'),
  );

/**
 * The layers that at least one of `on` has; `raised` only where it is not the bare ground of every pack, and `relief`
 * only where it is something else than the ground.
 */
export function archivesOf(on: readonly GroundOnMap[]): ReadonlyMap<TileLayer, Archive> {
  const found = new Map<TileLayer, Archive>();
  for (const key of KEYS) {
    const from = key === 'objects' ? on.filter(hasFreeBlocks) : on;
    const layers = from.flatMap(({ manifest }) => layerOf(manifest.layers, key) ?? []);
    const [first] = layers;
    const hasWoods = found.get('objects')?.vectorLayers.includes('woods') === true;
    const isBare = !layers.some(isSurface);
    if (first === undefined || (key === 'raised' && isBare)) continue;
    if (key === 'relief' && isBare && !hasWoods) continue;
    found.set(key, {
      key,
      tileSizePx: first.tileSizePx,
      minZoom: Math.min(...layers.map(({ minZoom }) => minZoom)),
      maxZoom: Math.max(
        ...layers.map(({ maxZoom }) => maxZoom),
        ...(key === 'relief' && hasWoods ? [WOODS_ZOOM] : []),
      ),
      vectorLayers: [...new Set(layers.flatMap(({ vectorLayers }) => vectorLayers))],
    });
  }
  return found;
}

/** The heights to which the map in 3D raises the ground of `archives`: with what stands on it when it is wanted. */
export const raisedOf = (
  archives: ReturnType<typeof archivesOf>,
  hasObjects = true,
): Archive | undefined =>
  (hasObjects ? archives.get('relief') : undefined) ?? archives.get('elevation');
