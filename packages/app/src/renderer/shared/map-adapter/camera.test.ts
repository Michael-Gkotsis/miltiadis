import type { Map as MapLibreMap } from 'maplibre-gl';
import { expect, test } from 'vitest';
import { createCamera } from './camera.ts';

test(
  'a line over raised ground has the pixels of its course, and no place behind the camera is drawn',
  { tags: ['hot:view'] },
  () => {
    const seen = { isRaised: false, pitch: 0, bearing: 0 };
    const map = {
      getTerrain: () => (seen.isRaised ? {} : null),
      getPitch: () => seen.pitch,
      getBearing: () => seen.bearing,
      getZoom: () => 9,
      getCenter: () => ({ lng: 24, lat: 0 }),
      getCanvas: () => ({ clientHeight: 1000 }),
      // A hill of 40 pixels at 24.05 degrees east.
      project: ([lon, lat]: [number, number]) => ({
        x: (lon - 24) * 1000,
        y:
          0 - lat * 1000 - (seen.isRaised ? 40 * Math.max(0, 1 - Math.abs(lon - 24.05) / 0.05) : 0),
      }),
    } as unknown as MapLibreMap;
    const camera = createCamera(map, () => null, { get: () => null, set: () => undefined });
    const line = [
      { lonDeg: 24, latDeg: 0 },
      { lonDeg: 24.1, latDeg: 0 },
    ];
    expect(camera.projectPath(line).map((at) => at?.map(Math.round))).toEqual([
      [0, 0],
      [100, 0],
    ]);

    seen.isRaised = true;
    const path = camera.projectPath(line);
    expect.soft(path.length).toBeGreaterThan(8);
    expect.soft(Math.min(...path.map((at) => at?.[1] ?? 0))).toBeLessThan(-35);

    // The camera stands 1500 pixels away. Tilted by 60 degrees, what lies more than 1650 pixels back,
    // which is 2.3 degrees here, is behind it: to the south, and to the north once the map is turned.
    const out = new Float64Array(2);
    const isDrawn = (latDeg: number): boolean => {
      camera.project(24, latDeg, out);
      return Math.abs(out[1] ?? 0) < 50_000;
    };
    seen.pitch = 60;
    expect.soft([-2.4, -2.2, 2.4].map(isDrawn)).toEqual([false, true, true]);
    seen.bearing = 180;
    expect.soft([-2.4, 2.2, 2.4].map(isDrawn)).toEqual([true, true, false]);
    const across = camera.projectPath([0, 5].map((latDeg) => ({ lonDeg: 24, latDeg })));
    expect.soft(across[0]).not.toBeNull();
    expect.soft(across.at(-1)).toBeNull();
  },
);
