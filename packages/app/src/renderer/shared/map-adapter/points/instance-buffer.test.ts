import { geodeticFromGridMm, GeoStatus, packFrameOf } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { createInstanceWriter, FLAG_HIDDEN, INSTANCE_BYTES } from './instance-buffer.ts';
import { createMercatorGrid } from './mercator-grid.ts';

/** The frame of the fixture pack, near the eastern edge of zone 34, where grid north leans. */
const FRAME = packFrameOf({
  frame: {
    utmZone: 34,
    hemisphere: 'N',
    originEastingM: 761_344,
    originNorthingM: 4_208_128,
    widthM: 4096,
    heightM: 4096,
  },
});
const WINDOW = { eastMm: 0, northMm: 0, widthMm: 4_096_000, heightMm: 4_096_000 };
/** The length of the equator, which the width of the Web Mercator square stands for. */
const EQUATOR_M = 40_075_016.686;

/** The projection itself, which the lattice stands in for: latitude, longitude and Web Mercator. */
function exact(eastMm: number, northMm: number) {
  const at = new Float64Array(2);
  expect(geodeticFromGridMm(FRAME, eastMm, northMm, at)).toBe(GeoStatus.Ok);
  const [lat = 0, lon = 0] = at;
  const radians = (lat * Math.PI) / 180;
  const y = 0.5 - Math.log((1 + Math.sin(radians)) / (1 - Math.sin(radians))) / (4 * Math.PI);
  return { lat, lon, x: (lon + 180) / 360, y };
}

test(
  'a tick holds each place within 3 mm of the projection, turned from true north, 24 bytes each',
  { tags: ['format'] },
  () => {
    const writer = createInstanceWriter(createMercatorGrid(FRAME, WINDOW));
    const places = [
      [0, 0],
      [4_096_000, 4_096_000],
      [1_234_567, 3_210_987],
      [2_079_999, 31_001],
    ] as const;
    const view = new DataView(new ArrayBuffer(places.length * INSTANCE_BYTES));
    places.forEach(([eastMm, northMm], index) => {
      writer.write(view, index, {
        prevEastMm: eastMm,
        prevNorthMm: northMm,
        eastMm,
        northMm,
        prevHeading: 0,
        heading: 16_384,
        icon: 3,
        flags: FLAG_HIDDEN,
      });
    });

    // The bearing of grid north from true north at the middle, from two exact positions.
    const south = exact(2_048_000, 2_048_000);
    const north = exact(2_048_000, 3_048_000);
    const east = (north.lon - south.lon) * Math.cos((south.lat * Math.PI) / 180);
    const lean = (Math.atan2(east, north.lat - south.lat) / (2 * Math.PI)) * 65_536;
    expect(Math.abs(lean)).toBeGreaterThan(100);

    places.forEach(([eastMm, northMm], index) => {
      const at = index * 24;
      const truth = exact(eastMm, northMm);
      const metres = EQUATOR_M * Math.cos((truth.lat * Math.PI) / 180);
      for (const offset of [0, 8]) {
        const dx = view.getFloat32(at + offset, true) + writer.origin.x - truth.x;
        const dy = view.getFloat32(at + offset + 4, true) + writer.origin.y - truth.y;
        expect.soft(Math.hypot(dx, dy) * metres, `place ${String(index)}`).toBeLessThan(0.003);
      }
      // Grid north and grid east, as binary angles from true north, within one unit (20").
      expect.soft(view.getUint16(at + 16, true)).toBe((Math.round(lean) + 65_536) % 65_536);
      expect.soft(view.getUint16(at + 18, true)).toBe(16_384 + Math.round(lean));
      expect
        .soft([view.getUint8(at + 20), view.getUint8(at + 21), view.getUint16(at + 22, true)])
        .toEqual([3, 2, 0]);
    });
  },
);
