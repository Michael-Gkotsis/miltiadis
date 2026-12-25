/**
 * The views of the map as a part of the project, in the entry `map.json`
 * (`docs/plans/map-projects.md` section 2).
 *
 * @remarks
 * Owns: `MAP_PART`.
 * Does not own: the shape of the entry (`@miltiadis/domain`), a view between its saved form and the one of
 * the camera (`entities/map-project`), or when a view is taken (`named-views.ts`,
 * `present-view.ts`).
 * Runs in: Electron renderer, without the DOM.
 */
import { ok, parseProjectMap, projectMapEntry, type ProjectMap } from '@miltiadis/domain';
import type { ProjectPart } from '@/entities/map-project/index.ts';

export type MapInProject = Pick<ProjectMap, 'description' | 'view' | 'lastViewId'> & {
  readonly views: readonly ProjectMap['views'][number][];
};

const EMPTY: MapInProject = { description: '', view: null, lastViewId: 0, views: [] };

export const MAP_PART: ProjectPart<MapInProject> = {
  path: 'map.json',
  empty: EMPTY,
  write: (state) =>
    state.view === null && state.lastViewId === 0 && state.description === ''
      ? null
      : projectMapEntry({
          kind: 'project-map',
          schemaVersion: 1,
          ...state,
          views: [...state.views],
        }),
  read(data) {
    const read = parseProjectMap(data);
    if (!read.ok) return read;
    const { description, view, lastViewId, views } = read.value;
    return ok({ description, view, lastViewId, views });
  },
  // Where the map stands is no work, so an undo leaves it there.
  settle: (restored, { view, lastViewId }) => ({ ...restored, view, lastViewId }),
};
