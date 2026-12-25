/**
 * The two parts of the terrain tools that look at lines and at several places, one of each for a map (M2
 * plan, T62 to T64).
 *
 * @remarks
 * Owns: making them once and handing out the same ones.
 * Does not own: what they do (`overview.ts`, `seen-from.ts`).
 * Runs in: Electron renderer.
 */
import type { Settings } from '@miltiadis/domain';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { drawnLinesOf } from './drawn-lines.ts';
import { createOverview, type OverviewWork } from './overview.ts';
import { createSeenFrom, type SeenFrom } from './seen-from.ts';
import { terrainToolsOf } from './terrain-tools.ts';

export interface Areas {
  readonly overview: OverviewWork;
  readonly seenFrom: SeenFrom;
}

const all = new WeakMap<MapAdapter, Areas>();

/** The ones of `map`. */
export function areasOf(map: MapAdapter, terrain: TerrainClient, settings: Settings): Areas {
  let found = all.get(map);
  if (found === undefined) {
    const tools = terrainToolsOf(map, terrain, settings);
    const drawn = drawnLinesOf(terrain);
    found = {
      overview: createOverview({ map, terrain, tools, drawn }),
      seenFrom: createSeenFrom(terrain, tools, drawn),
    };
    all.set(map, found);
  }
  return found;
}
