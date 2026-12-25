/**
 * The views of the map as a part of the project, in the entry `map.json`
 * (`docs/plans/map-projects.md` section 2).
 *
 * @remarks
 * Owns: `MAP_PART`, and a view of the map between its saved form and the one of the camera.
 * Does not own: the shape of the entry (`@miltiadis/domain`), or when a view is taken (`named-views.ts`,
 * `present-view.ts`).
 * Runs in: Electron renderer, without the DOM.
 */
import {
  heldWhole,
  ok,
  parseProjectMap,
  placeOfSaved,
  projectMapEntry,
  savedPlace,
  savedTurn,
  type ProjectMap,
  type SavedMapView,
} from '@miltiadis/domain';
import type { ProjectPart } from '@/entities/map-project/index.ts';
import type { CameraPose } from '@/shared/map-adapter/index.ts';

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

const MILLI = 1000;
const TURN = 360 * MILLI;

export function savedView({
  center,
  zoom,
  bearingDeg,
  pitchDeg,
  relief,
}: CameraPose): SavedMapView {
  const [latE8, lonE8] = savedPlace(center);
  return {
    ...{ latE8, lonE8 },
    zoomMilli: heldWhole(zoom * MILLI, 0, 30 * MILLI),
    bearingMilliDeg: savedTurn(bearingDeg),
    pitchMilliDeg: heldWhole(pitchDeg * MILLI, 0, 90 * MILLI),
    is3d: relief !== null,
    heightScaleMilli: heldWhole((relief ?? 1) * MILLI, MILLI, 3 * MILLI),
    centreHeightMm: null,
  };
}

export const poseOf = (view: SavedMapView): CameraPose => ({
  center: placeOfSaved([view.latE8, view.lonE8]),
  zoom: view.zoomMilli / MILLI,
  bearingDeg: view.bearingMilliDeg / MILLI,
  pitchDeg: view.pitchMilliDeg / MILLI,
  relief: view.is3d ? view.heightScaleMilli / MILLI : null,
});

/** About a metre: what the map makes of a place on its way to pixels and back is far less. */
const NEAR_E8 = 1000;
const NEAR_MILLI = 1;

/** Whether both show the same. */
export function isSameView(one: SavedMapView, other: SavedMapView): boolean {
  const turned = Math.abs(one.bearingMilliDeg - other.bearingMilliDeg);
  return (
    Math.abs(one.latE8 - other.latE8) <= NEAR_E8 &&
    Math.abs(one.lonE8 - other.lonE8) <= NEAR_E8 &&
    Math.abs(one.zoomMilli - other.zoomMilli) <= NEAR_MILLI &&
    Math.min(turned, TURN - turned) <= NEAR_MILLI &&
    Math.abs(one.pitchMilliDeg - other.pitchMilliDeg) <= NEAR_MILLI &&
    one.is3d === other.is3d &&
    (!one.is3d || one.heightScaleMilli === other.heightScaleMilli)
  );
}
