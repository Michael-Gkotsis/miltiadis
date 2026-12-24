import { GeoStatus, tmForward, tmInverse } from '@miltiadis/domain';
import { seededInts } from '@miltiadis/domain/testing';
import proj4 from 'proj4';
import { expect, test } from 'vitest';

test(
  'proj4 gives the same UTM coordinates and the same position back, in any zone',
  { tags: ['hot:geo'] },
  () => {
    const random = seededInts(6);
    const out = new Float64Array(4);
    for (let i = 0; i < 100; i += 1) {
      const zone = 1 + random.below(60);
      const lat = random.below(1_640_000) / 10_000 - 80;
      const lon = zone * 6 - 183 + random.below(60_000) / 10_000 - 3;
      const south = lat < 0;
      const name = `${String(lat)}, ${String(lon)}, zone ${String(zone)}`;
      const utm = proj4(`+proj=utm +zone=${String(zone)}${south ? ' +south' : ''} +datum=WGS84`);
      const [easting = NaN, northing = NaN] = utm.forward([lon, lat]);
      expect.soft(tmForward(zone * 6 - 183, south, lat, lon, out), name).toBe(GeoStatus.Ok);
      expect.soft(out[0], name).toBeCloseTo(easting, 5);
      expect.soft(out[1], name).toBeCloseTo(northing, 5);
      expect.soft(tmInverse(zone * 6 - 183, south, easting, northing, out)).toBe(GeoStatus.Ok);
      const [backLon = NaN, backLat = NaN] = utm.inverse([easting, northing]);
      expect.soft(out[0], name).toBeCloseTo(backLat, 9);
      expect.soft(out[1], name).toBeCloseTo(backLon, 9);
    }
  },
);
