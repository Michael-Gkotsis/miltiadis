/**
 * The World Magnetic Model: the declination at a place and a date (SIM-GEO-02; M1 plan 4.7).
 *
 * @remarks
 * Owns: the evaluation of the model to degree 12 and the span of dates it answers for.
 * Does not own: the coefficients (`wmm2025.generated.ts`, written by `pnpm tools geo:gen-wmm`); the
 * clock (the caller passes the decimal year); the warning about a date outside the validity period.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: `+ - * /`, `sqrt` and the float functions of `det-math`, in one fixed order. The
 * answers are within the precision of the published test values. Test: `wmm.test.ts`, against
 * `fixtures/geo/wmm2025-test-values.csv`.
 *
 * Near the poles. At a geographic pole every direction is south or north, so the declination is
 * counted from the meridian of the longitude that was asked for: the value it tends to along that
 * meridian. Near a magnetic pole (in 2025 about 86 N 139 E and 64 S 135 E) the horizontal field is
 * weak: the answer is still the model's, but it changes by degrees within a kilometre and a compass
 * does not follow it. The authors of the model advise against a compass where the horizontal field is
 * below 2000 nT, which happens only north of 79 N and in the sea off Antarctica between 128 E and
 * 142 E. The answer does not mark such a place.
 */
import { InvariantError } from '../../core/errors.ts';
import { abs, atan2, cos, sin, sqrt } from '../../det-math/index.ts';
import { type Declination, declinationFromDegrees } from '../bearing.ts';
import { WGS84 } from '../ellipsoid.ts';
import { DEGREES_PER_RADIAN, type Geodetic, RADIANS_PER_DEGREE } from '../geodetic.ts';
import { WMM_COEFFICIENTS, WMM_DEGREE, WMM_EPOCH } from './wmm2025.generated.ts';

/** The radius of the sphere to which the coefficients refer, in metres. */
const REFERENCE_RADIUS_M = 6_371_200;

/** Years after the epoch for which the model is published. */
const VALID_YEARS = 5;

// The heights answered, in metres: the deepest sea floor to the upper end of the model.
const LOWEST_M = -11_000;
const HIGHEST_M = 850_000;

/** What the model says about the declination at one place and date. */
export interface ModelDeclination {
  /** The angle from true north to magnetic north, east positive, in degrees: above -180, up to 180. */
  readonly declinationDeg: number;
  /** The rate at which it changes at that date, in degrees per year, east positive. */
  readonly annualChangeDeg: number;
  /** True for a date before 2025.0 or after 2030.0: the value is an extrapolation to warn about. */
  readonly outsideValidity: boolean;
}

/** A place in geocentric terms, as the sum over the coefficients needs it. */
interface Site {
  /** Sine and cosine of the geocentric latitude. */
  readonly sinLat: number;
  readonly cosLat: number;
  /** Sine and cosine of the geocentric latitude minus the geodetic one. */
  readonly sinTilt: number;
  readonly cosTilt: number;
  readonly sinLon: number;
  readonly cosLon: number;
  /** The reference radius over the distance to the centre of the earth. */
  readonly radiusRatio: number;
}

function siteOf(latDeg: number, lonDeg: number, heightM: number): Site {
  const sinGeodetic = sin(latDeg * RADIANS_PER_DEGREE);
  const cosGeodetic = cos(latDeg * RADIANS_PER_DEGREE);
  const normalM =
    WGS84.semiMajorM / sqrt(1 - WGS84.eccentricitySquared * sinGeodetic * sinGeodetic);
  const fromAxisM = (normalM + heightM) * cosGeodetic;
  const abovePlaneM = (normalM * (1 - WGS84.eccentricitySquared) + heightM) * sinGeodetic;
  const radiusM = sqrt(fromAxisM * fromAxisM + abovePlaneM * abovePlaneM);
  const sinLat = abovePlaneM / radiusM;
  const cosLat = fromAxisM / radiusM;
  return {
    sinLat,
    cosLat,
    sinTilt: sinLat * cosGeodetic - cosLat * sinGeodetic,
    cosTilt: cosLat * cosGeodetic + sinLat * sinGeodetic,
    sinLon: sin(lonDeg * RADIANS_PER_DEGREE),
    cosLon: cos(lonDeg * RADIANS_PER_DEGREE),
    radiusRatio: REFERENCE_RADIUS_M / radiusM,
  };
}

/**
 * The north and east parts of the field in the horizontal plane of the ellipsoid, for the
 * coefficients `main * g + change * dg`.
 *
 * The Legendre functions P(n, m) of the sine of the latitude are Schmidt semi-normalised. For m from 1
 * the sum carries q = P / cos(latitude), which obeys the same recurrence and starts at 1. The east part
 * and the slope of P are polynomials in q, so nothing is divided by the cosine and a pole is a place
 * like any other. P itself is needed only for the vertical part and for m = 0, where q is P.
 *
 * UNITS: 0.1 nT for the field (`main` 1, `change` years after the epoch); 0.1 nT per year for its rate
 * (0, 1).
 */
function horizontalField(
  site: Site,
  main: number,
  change: number,
): { readonly north: number; readonly east: number } {
  const { sinLat, cosLat, sinLon, cosLon, radiusRatio } = site;
  let northward = 0; // along the geocentric meridian
  let east = 0;
  let down = 0; // towards the centre of the earth
  let sinOrder = 0; // sine and cosine of m times the longitude
  let cosOrder = 1;
  let diagonal = 1; // q(m, m)
  let orderPower = radiusRatio * radiusRatio; // radiusRatio to the power m + 2
  for (let m = 0; m <= WMM_DEGREE; m += 1) {
    if (m > 0) {
      const turned = sinOrder * cosLon + cosOrder * sinLon;
      cosOrder = cosOrder * cosLon - sinOrder * sinLon;
      sinOrder = turned;
      orderPower *= radiusRatio;
    }
    if (m > 1) diagonal *= cosLat * sqrt((2 * m - 1) / (2 * m));
    let q = diagonal;
    let below = 0; // q(n - 1, m)
    let rootBelow = 0; // sqrt((n - 1)^2 - m^2)
    let power = orderPower; // radiusRatio to the power n + 2
    for (let n = m; n <= WMM_DEGREE; n += 1) {
      const root = sqrt(n * n - m * m);
      if (n > m) {
        const next = ((2 * n - 1) * sinLat * q - rootBelow * below) / root;
        below = q;
        q = next;
        power *= radiusRatio;
      }
      rootBelow = root;
      if (n === 0) continue; // the model has no term of degree 0
      const row = 4 * ((n * (n + 1)) / 2 + m - 1);
      const g = main * (WMM_COEFFICIENTS[row] ?? 0) + change * (WMM_COEFFICIENTS[row + 2] ?? 0);
      const h = main * (WMM_COEFFICIENTS[row + 1] ?? 0) + change * (WMM_COEFFICIENTS[row + 3] ?? 0);
      const along = power * (g * cosOrder + h * sinOrder);
      const across = power * (g * sinOrder - h * cosOrder);
      if (m === 0) {
        down -= (n + 1) * along * q;
      } else {
        down -= (n + 1) * along * q * cosLat;
        northward += along * (n * sinLat * q - root * below);
        east += m * across * q;
        // The slope of P(n, 0) is sqrt(n (n + 1) / 2) P(n, 1).
        if (m === 1) {
          const zonal = main * (WMM_COEFFICIENTS[row - 4] ?? 0);
          const zonalChange = change * (WMM_COEFFICIENTS[row - 2] ?? 0);
          northward -= power * (zonal + zonalChange) * sqrt((n * (n + 1)) / 2) * q * cosLat;
        }
      }
    }
  }
  return { north: northward * site.cosTilt - down * site.sinTilt, east };
}

/**
 * The declination of the World Magnetic Model 2025 at a place of WGS 84.
 *
 * @remarks
 * The height is above the ellipsoid; above sea level serves as well, because 100 m change the
 * declination by less than 0.002 degree between 55 S and 55 N. The model describes the field of the
 * earth's core only: near the ground, iron and local rock can add degrees. See the module header for
 * the poles.
 *
 * @param latDeg - Geodetic latitude, -90 to 90.
 * @param lonDeg - Longitude, east positive, -360 to 360.
 * @param heightM - Height in metres, -11,000 to 850,000.
 * @param decimalYear - The date, such as 2026.5 for the middle of 2026. Any finite number: outside
 * 2025.0 to 2030.0 the yearly change goes on and `outsideValidity` is true.
 * @throws InvariantError `geo.range` when an argument is outside its range or not a number. Callers
 * validate coordinates first, so the throw marks a bug.
 */
export function declinationDeg(
  latDeg: number,
  lonDeg: number,
  heightM: number,
  decimalYear: number,
): ModelDeclination {
  const inRange =
    abs(latDeg) <= 90 &&
    abs(lonDeg) <= 360 &&
    heightM >= LOWEST_M &&
    heightM <= HIGHEST_M &&
    Number.isFinite(decimalYear);
  if (!inRange) throw new InvariantError('geo.range', { data: { function: 'declinationDeg' } });
  const site = siteOf(latDeg, lonDeg, heightM);
  const years = decimalYear - WMM_EPOCH;
  const field = horizontalField(site, 1, years);
  const rate = horizontalField(site, 0, 1);
  const squared = field.north * field.north + field.east * field.east;
  return {
    declinationDeg: atan2(field.east, field.north) * DEGREES_PER_RADIAN,
    // The derivative of atan2; it has none where the horizontal field is exactly 0.
    annualChangeDeg:
      squared === 0
        ? 0
        : ((field.north * rate.east - field.east * rate.north) / squared) * DEGREES_PER_RADIAN,
    outsideValidity: years < 0 || years > VALID_YEARS,
  };
}

/** The declination in the units of the bearings. */
export interface WmmAnswer {
  readonly declination: Declination;
  /** The change in one year, east positive. */
  readonly annualChange: Declination;
  /** True for a date before 2025.0 or after 2030.0: the value is an extrapolation to warn about. */
  readonly outsideValidity: boolean;
}

/**
 * `declinationDeg` for a position, as the angle that `magneticFromTrue` and `trueFromMagnetic` take.
 *
 * @throws InvariantError `geo.range`, as `declinationDeg` does.
 */
export function wmmDeclination(p: Geodetic, heightM: number, decimalYear: number): WmmAnswer {
  const model = declinationDeg(p.latDeg, p.lonDeg, heightM, decimalYear);
  return {
    declination: declinationFromDegrees(model.declinationDeg),
    annualChange: declinationFromDegrees(model.annualChangeDeg),
    outsideValidity: model.outsideValidity,
  };
}
