/**
 * A view of the map between its saved form and the one of the camera.
 *
 * @remarks
 * Owns: `savedView`, `poseOf` and `heldPoseOf`, for all that a project keeps of views: the present one, those with a name,
 * and those of a video.
 * Does not own: the shape of a saved view (`@miltiadis/domain`) or moving the map (`shared/map-adapter`).
 * Runs in: Electron renderer, without the DOM.
 */
import {
  heldWhole,
  placeOfSaved,
  savedPlace,
  savedTurn,
  type SavedMapView,
} from '@miltiadis/domain';
import type { CameraPose } from '@/shared/map-adapter/index.ts';

const MILLI = 1000;
const TURN = 360 * MILLI;
/** The highest and the lowest that a saved view may say. */
const MOST_MM = 12_000 * MILLI;

export function savedView({
  center,
  zoom,
  bearingDeg,
  pitchDeg,
  relief,
  centerHeightM = null,
}: CameraPose): SavedMapView {
  const [latE8, lonE8] = savedPlace(center);
  return {
    latE8,
    lonE8,
    zoomMilli: heldWhole(zoom * MILLI, 0, 30 * MILLI),
    bearingMilliDeg: savedTurn(bearingDeg),
    pitchMilliDeg: heldWhole(pitchDeg * MILLI, 0, 90 * MILLI),
    is3d: relief !== null,
    heightScaleMilli: heldWhole((relief ?? 1) * MILLI, MILLI, 3 * MILLI),
    centreHeightMm:
      centerHeightM === null ? null : heldWhole(centerHeightM * MILLI, -MOST_MM, MOST_MM),
  };
}

export const poseOf = (view: SavedMapView): CameraPose => ({
  center: placeOfSaved([view.latE8, view.lonE8]),
  zoom: view.zoomMilli / MILLI,
  bearingDeg: view.bearingMilliDeg / MILLI,
  pitchDeg: view.pitchMilliDeg / MILLI,
  relief: view.is3d ? view.heightScaleMilli / MILLI : null,
});

/** `poseOf` with the middle held at its height, for one view after the other. */
export const heldPoseOf = (view: SavedMapView): CameraPose => ({
  ...poseOf(view),
  centerHeightM: view.centreHeightMm === null ? null : view.centreHeightMm / MILLI,
  isHeightHeld: true,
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
