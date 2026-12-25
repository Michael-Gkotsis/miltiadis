/**
 * Places and pixels of a view that no map shows, seen from straight above (M2 plan 1.11, T103).
 *
 * @remarks
 * Owns: `flatCamera`: the Web Mercator projection of a frame of any size, for the grid of a picture and of each
 * frame of a video.
 * Does not own: the view of the map in the window (`camera.ts`), or a tilted view.
 * Runs in: every runtime. No DOM.
 */
import type { CameraPose, MapCamera } from './camera.ts';

/** UNITS: CSS pixels of the world at zoom 0. */
const WORLD_PX = 512;
const TURN = 360;

/** Between 0 and 1 from west to east, and from north to south. */
const worldOf = (lonDeg: number, latDeg: number): readonly [number, number] => [
  0.5 + lonDeg / TURN,
  0.5 - Math.log(Math.tan(Math.PI / 4 + (latDeg * Math.PI) / TURN)) / (2 * Math.PI),
];

/** The view at `pose` in a frame; its tilt is not looked at. */
export function flatCamera(
  { center, zoom, bearingDeg }: Omit<CameraPose, 'pitchDeg'>,
  { width, height }: { readonly width: number; readonly height: number },
): Pick<MapCamera, 'project' | 'unproject'> {
  const [middleX, middleY] = worldOf(center.lonDeg, center.latDeg);
  const scale = WORLD_PX * 2 ** zoom;
  const turn = (bearingDeg * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return {
    project(lonDeg, latDeg, out) {
      const [x, y] = worldOf(lonDeg, latDeg);
      // The nearer way round the world.
      const east = (x - middleX - Math.round(x - middleX)) * scale;
      const south = (y - middleY) * scale;
      out[0] = width / 2 + east * cos + south * sin;
      out[1] = height / 2 - east * sin + south * cos;
    },
    unproject(xPx, yPx, out) {
      const [right, down] = [xPx - width / 2, yPx - height / 2];
      const x = middleX + (right * cos - down * sin) / scale;
      const y = middleY + (right * sin + down * cos) / scale;
      const lonDeg = (x - 0.5) * TURN;
      out[0] = lonDeg - TURN * Math.round(lonDeg / TURN);
      out[1] = (Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) * TURN) / Math.PI - 90;
    },
  };
}
