/**
 * Keeps the terrain service on the open terrain pack (M2 plan 2.4).
 *
 * @remarks
 * Owns: telling the client which pack to open, at once and at each change of it or of the heights that were
 * added to it, reading its two settings, and handing the service to the performance scenarios when they ask
 * for it (M2 plan 5.6).
 * Does not own: opening a pack (`features/open-pack`), the store (`entities/terrain-pack`) or the
 * workers (`shared/worker-client`).
 * Runs in: Electron renderer.
 */
import type { PackState, PackStore } from '@/entities/terrain-pack/index.ts';
import type { Api } from '@/shared/api/index.ts';
import type { TerrainClient, TerrainClientDeps } from '@/shared/worker-client/index.ts';

/** What the workers are started with; a setting that cannot be read is `auto`. */
export const terrainSettings = async (
  settings: Api['settings'],
): ReturnType<TerrainClientDeps['settings']> => {
  const [kernelSet, memoryClass] = await Promise.all([
    settings.get('terrain.kernelSet'),
    settings.get('terrain.memoryClass'),
  ]);
  return {
    kernelSet: kernelSet.ok ? kernelSet.value : 'auto',
    memoryClass: memoryClass.ok ? memoryClass.value : 'auto',
  };
};

/** Follows `packs` for as long as the application runs. */
export function openTerrain(terrain: TerrainClient, { store }: PackStore): void {
  const open = ({ pack, patches }: PackState): void => {
    void terrain.openPack(pack === null ? null : { ...pack, patches });
  };
  open(store.getState());
  // As the map is handed over (`map-host/load-map.ts`), to a chunk that the application never loads.
  window.addEventListener('miltiadis:terrain-request', ({ detail }) => {
    detail(terrain);
  });
  store.subscribe((now, before) => {
    if (now.pack !== before.pack || now.patches !== before.patches) open(now);
  });
}
