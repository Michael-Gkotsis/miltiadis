import { expect, test } from 'vitest';
import { seededInts } from '../testing/seeded-ints.ts';
import { GRS80, INTERNATIONAL_1924, WGS84 } from './ellipsoid.ts';
import { GeoStatus, tmForward, tmInverse } from './transverse-mercator.ts';

const DEGREES = 57.29577951308232;

/** A fraction of whole numbers. */
type Fraction = readonly [bigint, bigint];

const plus = ([a, b]: Fraction, [c, d]: Fraction): Fraction => [a * d + c * b, b * d];
const times = ([a, b]: Fraction, [c, d]: Fraction): Fraction => [a * c, b * d];
const over = (a: Fraction, [c, d]: Fraction): Fraction => times(a, [d, c]);

/** The double nearest to a positive fraction above 2^-60: `Number` rounds a whole number correctly. */
const nearestDouble = ([a, b]: Fraction): number =>
  // The last bit stands for everything the division cut off.
  Number(((a << 160n) / b) | 1n) / Number(1n << 160n);

/** The value at `n` of a polynomial whose first term is `n` to the power `from`. */
function polynomial(n: Fraction, from: number, coefficients: readonly Fraction[]): Fraction {
  let sum: Fraction = [0n, 1n];
  for (const c of coefficients.toReversed()) sum = plus(c, times(n, sum));
  for (let i = 0; i < from; i += 1) sum = times(n, sum);
  return sum;
}

test(
  'the constants of each ellipsoid are the doubles nearest to their exact values',
  { tags: ['hot:geo'] },
  () => {
    const one: Fraction = [1n, 1n];
    // Karney 2011, equations 35 and 36: the coefficients of n^j, n^(j+1) and so on to n^6.
    const alpha = [
      '1/2 -2/3 5/16 41/180 -127/288 7891/37800',
      '13/48 -3/5 557/1440 281/630 -1983433/1935360',
      '61/240 -103/140 15061/26880 167603/181440',
      '49561/161280 -179/168 6601661/7257600',
      '34729/80640 -3418889/1995840',
      '212378941/319334400',
    ];
    const beta = [
      '1/2 -2/3 37/96 -1/360 -81/512 96199/604800',
      '1/48 1/15 -437/1440 46/105 -1118711/3870720',
      '17/480 -37/840 -209/4480 5569/90720',
      '4397/161280 -11/504 -830251/7257600',
      '4583/161280 -108847/3991680',
      '20648693/638668800',
    ];
    const values = (n: Fraction, rows: readonly string[]): number[] =>
      rows.map((row, index) => {
        const coefficients = row.split(' ').map((text): Fraction => {
          const [top = '', bottom = ''] = text.split('/');
          return [BigInt(top), BigInt(bottom)];
        });
        return nearestDouble(polynomial(n, index + 1, coefficients));
      });
    // The semi-major axis and the flattening are those that PROJ 9.8.1 has for EPSG:4326, 4121 and 4230.
    const ellipsoids = [
      ['WGS 84', WGS84, 6_378_137n, [1_000_000_000n, 298_257_223_563n]],
      ['GRS 1980', GRS80, 6_378_137n, [1_000_000_000n, 298_257_222_101n]],
      ['International 1924', INTERNATIONAL_1924, 6_378_388n, [1n, 297n]],
    ] as const;
    for (const [name, ellipsoid, semiMajor, f] of ellipsoids) {
      const n = over(f, plus([2n, 1n], times([-1n, 1n], f)));
      const a: Fraction = [semiMajor, 1n];
      const quarter = polynomial(times(n, n), 0, [one, [1n, 4n], [1n, 64n], [1n, 256n]]);
      const e2 = times(f, plus([2n, 1n], times([-1n, 1n], f)));
      // Squared exactly, the literal lies on the square's side of both neighbours half a step away.
      const steps = BigInt(ellipsoid.eccentricity * Number(1n << 56n)); // one step of the double is 1 here
      const [top, bottom] = e2;
      const square = (halfSteps: bigint): bigint => halfSteps * halfSteps * bottom;
      expect.soft(square(2n * steps - 1n) < top << 114n, name).toBe(true);
      expect.soft(square(2n * steps + 1n) > top << 114n, name).toBe(true);
      expect.soft(ellipsoid, name).toEqual({
        semiMajorM: Number(semiMajor),
        semiMinorM: nearestDouble(times(a, plus(one, times([-1n, 1n], f)))),
        flattening: nearestDouble(f),
        eccentricity: ellipsoid.eccentricity,
        eccentricitySquared: nearestDouble(e2),
        rectifyingRadiusM: nearestDouble(over(times(a, quarter), plus(one, n))),
        forwardSeries: values(n, alpha),
        inverseSeries: values(n, beta),
      });
    }
  },
);

test(
  'a position projects to its known easting, northing, convergence and scale, and back; one out of reach has a status',
  { tags: ['hot:geo'] },
  () => {
    const out = new Float64Array(4);
    // Latitude, longitude and zone; easting, northing, convergence in degrees and scale: `GeoConvert` 2.7 of
    // GeographicLib, -u and -c with -p 7; PROJ 9.8.1 gives the same metres.
    const known: readonly (readonly [string, readonly number[], readonly number[]])[] = [
      [
        'Athens',
        [37.9715, 23.7267, 34],
        [739511.7624801, 4206160.9153076, 1.678452447772, 1.00030659698303],
      ],
      [
        'zone edge, west',
        [38, 23.9999999, 34],
        [763421.3672544, 4210063.0336829, 1.848046166419, 1.00045472717312],
      ],
      [
        'zone edge, east',
        [38, 24, 35],
        [236578.6239629, 4210063.0339663, -1.848046228091, 1.00045472723013],
      ],
      [
        'forced zone',
        [38.4, 24.05, 34],
        [766349.8120592, 4254603.1681859, 1.895614006365, 1.00047375963873],
      ],
      [
        'south',
        [-33.5, 151, 56],
        [314214.3899926, 6291490.6461214, 1.104190216245, 1.00002555337402],
      ],
      ['on the equator and the meridian', [0, 21, 34], [500000, 0, 0, 0.9996]],
      [
        'across 180 degrees',
        [83.9, 180.5, 1],
        [470349.5531429, 9317573.4682149, -2.485862671798, 0.99961073910779],
      ],
    ];
    for (const [name, [lat = 0, lon = 0, zone = 0], [e = 0, n = 0, c = 0, k = 0]] of known) {
      const lon0 = zone * 6 - 183;
      expect.soft(tmForward(lon0, lat < 0, lat, lon, out), name).toBe(GeoStatus.Ok);
      const [easting = 0, northing = 0, convergence = 0, scale = 0] = out;
      expect.soft(easting, `${name}: easting`).toBeCloseTo(e, 6);
      expect.soft(northing, `${name}: northing`).toBeCloseTo(n, 6);
      expect.soft(convergence * DEGREES, `${name}: convergence`).toBeCloseTo(c, 11);
      expect.soft(scale, `${name}: scale`).toBeCloseTo(k, 13);
      expect.soft(tmInverse(lon0, lat < 0, e, n, out), name).toBe(GeoStatus.Ok);
      expect.soft(out[0], `${name}: latitude`).toBeCloseTo(lat, 11);
      expect.soft(out[1], `${name}: longitude`).toBeCloseTo(lon > 180 ? lon - 360 : lon, 11);
    }

    // The limit is 6 degrees from the central meridian, itself included.
    const { Ok, Range, OutOfZone } = GeoStatus;
    const forward: readonly (readonly [number, number, GeoStatus])[] = [
      [40, 27, Ok],
      [40, 27.000001, OutOfZone],
      [40, 14.999999, OutOfZone],
      [90, 21, Ok],
      [90.000001, 21, Range],
      [NaN, 21, Range],
      [40, Infinity, Range],
    ];
    for (const [lat, lon, status] of forward) {
      out.fill(7);
      expect
        .soft(tmForward(21, false, lat, lon, out), `${String(lat)}, ${String(lon)}`)
        .toBe(status);
      if (status !== Ok) expect.soft([...out]).toEqual([7, 7, 7, 7]);
    }
    const inverse: readonly (readonly [number, number, GeoStatus])[] = [
      [500_000, 9_997_000, Ok],
      [500_000, 9_999_000, OutOfZone], // beyond the pole
      [1_200_000, 100_000, OutOfZone],
      [1e9, 4_000_000, Range],
      [500_000, -1e15, Range],
      [NaN, 0, Range],
    ];
    for (const [e, n, status] of inverse) {
      expect.soft(tmInverse(21, false, e, n, out), `${String(e)}, ${String(n)}`).toBe(status);
    }
  },
);

test(
  'the inverse returns to the projected position within 6 degrees of the central meridian, with the same convergence and scale',
  { tags: ['hot:geo'] },
  () => {
    const random = seededInts(2);
    const out = new Float64Array(4);
    for (let i = 0; i < 100; i += 1) {
      const zone = 1 + random.below(60);
      const lat = random.below(16_400_000) / 100_000 - 80;
      const dLon = random.below(1_200_001) / 100_000 - 6;
      const lon0 = zone * 6 - 183;
      const name = `${String(lat)}, ${String(lon0)} + ${String(dLon)}`;
      expect.soft(tmForward(lon0, lat < 0, lat, lon0 + dLon, out), name).toBe(GeoStatus.Ok);
      const [easting = 0, northing = 0, convergence = 0, scale = 0] = out;
      expect.soft(tmInverse(lon0, lat < 0, easting, northing, out), name).toBe(GeoStatus.Ok);
      const back = (out[1] ?? 0) - lon0 - dLon;
      expect.soft(out[0], name).toBeCloseTo(lat, 9);
      expect
        .soft(back - 360 * Number(back > 180) + 360 * Number(back < -180), name)
        .toBeCloseTo(0, 9);
      expect.soft(out[2], name).toBeCloseTo(convergence, 12);
      expect.soft(out[3], name).toBeCloseTo(scale, 13);
    }
  },
);
