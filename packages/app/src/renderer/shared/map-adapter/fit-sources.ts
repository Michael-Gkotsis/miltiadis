/**
 * Other packs beside the one on the map, without a map that goes blank (M16 plan T03).
 *
 * @remarks
 * Owns: giving the sources that are on the map the zooms and bounds of a new style, and having the tiles read
 * again whose packs changed.
 * Does not own: the new style (`style/build-style.ts`) or setting it (`index.ts`).
 * Runs in: Electron renderer.
 *
 * MapLibre takes a source with other zooms for another source: it removes the one on the map with its tiles,
 * and the ground is blank until those of the new one are there. So the source itself is changed first; the
 * style that is set after it then finds nothing to do.
 */
import type { Map as MapLibreMap, SourceSpecification } from 'maplibre-gl';
import type { WorldBox } from './pmtiles/read-ahead.ts';
import { renewTiles } from './tile-memory.ts';

/** The part of a source of tiles that MapLibre changes in place. */
interface TiledSource {
  readonly minzoom: number;
  readonly maxzoom: number;
  readonly _options: Record<string, unknown>;
  setSourceProperty(change: () => void): void;
}

/** Brings the sources on `map` to `wanted`; `changed` is the ground of the packs that came or went. */
export function fitSources(
  map: MapLibreMap,
  wanted: Readonly<Record<string, SourceSpecification>>,
  changed: readonly WorldBox[],
): void {
  for (const [id, next] of Object.entries(wanted)) {
    if (!('tiles' in next) || map.getSource(id) === undefined) continue;
    // SAFETY: every source with tile URLs is one of MapLibre's three tiled ones.
    const source = map.getSource(id) as unknown as TiledSource;
    const { minzoom, maxzoom, bounds } = next;
    const isSame =
      source.minzoom === minzoom &&
      source.maxzoom === maxzoom &&
      JSON.stringify(source._options['bounds']) === JSON.stringify(bounds);
    if (isSame) renewTiles(map, id, changed);
    else {
      // This reads every tile again; each stays on the screen until its new one is there.
      source.setSourceProperty(() => {
        Object.assign(source._options, { minzoom, maxzoom, bounds });
      });
    }
  }
}
