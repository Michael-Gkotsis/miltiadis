/**
 * The one project of the window: made once, on the pack that is on the map, and opened again at the start
 * (`docs/plans/map-projects.md`; `docs/progress/M2-structure.md` decision 3).
 *
 * @remarks
 * Owns: the list of the parts that a project saves, telling the project which pack is on the map, bringing
 * the pack of a project that was opened, and opening the last project at the start.
 * Does not own: the project (`entities/map-project`), the windows (`features/manage-projects`) or opening a
 * pack (`features/open-pack`).
 * Runs in: Electron renderer, in the chunk of the workspace's parts.
 */
import {
  createMapProject,
  type AnyProjectPart,
  type ProjectPack,
} from '@/entities/map-project/index.ts';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import { createProjectWindows, type ProjectWindows } from '@/features/manage-projects/index.ts';
import { DRAWINGS_PART, measureSessionOf } from '@/features/measure/index.ts';
import { openPackOf } from '@/features/open-pack/index.ts';
import { keepInProject, KEPT_PART, terrainToolsOf } from '@/features/terrain-tools/index.ts';
import { createIpcProjects, type Api } from '@/shared/api/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import type { MapHost } from '../map-host/host-store.ts';

/** What a project saves beside its name, its marking and its pack. A feature adds its part here. */
const PARTS: readonly AnyProjectPart[] = [DRAWINGS_PART, KEPT_PART];

/** What the project of the window works with. */
export interface ProjectDeps {
  readonly api: Api;
  readonly packs: PackStore;
  readonly terrain: TerrainClient;
  readonly host: Pick<MapHost, 'store'>;
}

/** Makes the project for as long as the application runs, and opens the last one. */
export function startProject({ api, packs, terrain, host }: ProjectDeps): ProjectWindows {
  const projects = createIpcProjects();
  const project = createMapProject(projects, PARTS);
  const windows = createProjectWindows(projects, project);

  const packOnMap = (): ProjectPack => {
    const { pack, patches } = packs.store.getState();
    return (
      pack && {
        id: pack.manifest.id,
        name: pack.manifest.name,
        contentHash: pack.manifest.contentHash,
        patches: patches.map(({ contentHash }) => contentHash),
      }
    );
  };
  const followPack = (): void => {
    project.setPack(packOnMap());
  };
  packs.store.subscribe(followPack);
  followPack();

  /** Joins what works on the map to the project, once there is a map. */
  let isJoined = false;
  const join = (): void => {
    const { map } = host.store.getState();
    if (isJoined || map === null) return;
    isJoined = true;
    // First of all: the drawings of a session that was made without the project would not be saved.
    const { drawings } = measureSessionOf(map, api.settings, project.document);
    const sayPack = (): void => {
      const { pack } = packs.store.getState();
      if (pack !== null) drawings.setPack(pack.manifest.contentHash);
    };
    packs.store.subscribe(sayPack);
    sayPack();
    keepInProject(terrainToolsOf(map, terrain, api.settings), terrain, project, packOnMap);
  };
  host.store.subscribe(join);
  join();

  let { openings } = project.store.getState();
  project.store.subscribe((state) => {
    if (state.openings === openings) return;
    ({ openings } = state);
    const { pack } = state;
    // One that is not in the library leaves the map as it is, and a message says so.
    if (pack !== null) {
      const { id: uid, contentHash } = pack;
      void openPackOf(api, packs).openKnown({ uid, contentHash });
    }
  });

  windows.guardClosing();
  void windows.openLast();
  return windows;
}
