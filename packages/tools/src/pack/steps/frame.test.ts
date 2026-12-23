import { expect, test } from 'vitest';
import { parsePackBuildConfig } from '../config.ts';
import { aBuildConfig } from '../testing.ts';
import { frame, type FrameGeodesy } from './frame.ts';

/**
 * A stand-in projection with round numbers: a degree is 100 km, and as in a transverse Mercator the
 * northing of a parallel is smallest on the central meridian.
 */
const BEND = 10_000;
const geodesy: FrameGeodesy = {
  utmZoneOf: ({ lonDeg }) => ({ ok: true, value: Math.floor((lonDeg + 180) / 6) + 1 }),
  tmForward: (lon0, _south, lat, lon, out) => {
    if (Math.abs(lon - lon0) > 6) return 2;
    out.set([500_000 + (lon - lon0) * 1e5, lat * 1e5 + (lon - lon0) ** 2 * BEND]);
    return 0;
  },
  tmInverse: (lon0, _south, easting, northing, out) => {
    const way = (easting - 500_000) / 1e5;
    out.set([(northing - way ** 2 * BEND) / 1e5, lon0 + way]);
    return 0;
  },
  fitGrid: ({ widthM }) => ({
    maxScaleErrorPpm: widthM,
    convergence: { c0: 0, cE: 0, cN: 0, maxFitError: 0 },
  }),
};

function framing(extent: Record<string, number>, utmZone: number | 'auto' = 34) {
  const text = JSON.stringify({ ...aBuildConfig(), utmZone, extent });
  const config = parsePackBuildConfig(text, '.');
  if (!config.ok) throw config.error;
  return frame(config.value, geodesy);
}

test(
  'the frame holds the whole extent on the 512 m lattice, also where an edge bends outside its corners',
  { tags: ['hot:geo'] },
  () => {
    const extent = { minLon: 23.99, minLat: 38, maxLon: 24.01, maxLat: 38.012 };
    const made = framing(extent);
    if (!made.ok) throw made.error;
    const { frame: rectangle, extentE7, grid } = made.value;
    // East 799,000 to 801,000 and north 3,889,401 to 3,891,801, rounded out to multiples of 512 m.
    expect(rectangle).toEqual({
      utmZone: 34,
      hemisphere: 'N',
      originEastingM: 798_720,
      originNorthingM: 3_889_152,
      widthM: 2560,
      heightM: 3072,
    });
    expect(grid.maxScaleErrorPpm).toBe(2560);
    expect(extentE7.minLonE7).toBeLessThanOrEqual(extent.minLon * 1e7);
    expect(extentE7.maxLonE7).toBeGreaterThanOrEqual(extent.maxLon * 1e7);
    expect(extentE7.minLatE7).toBeLessThanOrEqual(extent.minLat * 1e7);
    expect(extentE7.maxLatE7).toBeGreaterThanOrEqual(extent.maxLat * 1e7);

    // The corners of this south edge project to 3,800,064.9 and its midpoint to 3,800,064.15; only the
    // point on the central meridian, 3,800,063.9, shows that the frame starts one lattice step lower.
    const bent = framing({ minLon: 20.99, minLat: 38.000_639, maxLon: 21.02, maxLat: 38.01 });
    expect(bent.ok && bent.value.frame.originNorthingM).toBe(3_799_552);

    // The zone of the centre, which lies on 24 degrees east; the south; and what is refused.
    const auto = framing(extent, 'auto');
    expect(auto.ok && auto.value.frame.utmZone).toBe(35);
    const south = framing({ ...extent, minLat: -38.012, maxLat: -38 });
    expect(south.ok && south.value.frame.hemisphere).toBe('S');
    const wide = framing({ ...extent, maxLon: 25.1 });
    expect(!wide.ok && wide.error.code).toBe('pack.extent-too-large');
    const far = framing(extent, 30);
    expect(!far.ok && far.error.code).toBe('pack.extent-out-of-zone');
  },
);
