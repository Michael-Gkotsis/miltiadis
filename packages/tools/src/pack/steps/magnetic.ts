/**
 * Step `magnetic`: the declination at the centre of the frame on the date of the build (M1 plan 4.7,
 * 4.9; SIM-GEO-02).
 *
 * @remarks
 * Owns: the magnetic block of the manifest.
 * Does not own: the model (`domain`, `geo/magnetic`); the date (the configuration).
 * Runs in: Node 24 and 26 only.
 *
 * UNITS: micro-degrees, east positive.
 *
 * DETERMINISM: the date is `builtOn`, never the clock. Test: `../pipeline.test.ts`.
 */
import {
  DataError,
  err,
  geodeticFromGridMm,
  GeoStatus,
  ok,
  packFrameOf,
  type PackManifest,
  type Result,
  wmmDeclination,
} from '@miltiadis/domain';
import type { PackBuildConfig } from '../config.ts';
import type { PackFraming } from './frame.ts';

/** The last day of the validity of WMM2025. */
const VALID_UNTIL = '2029-12-31';

/** Micro-degrees of one unit of a declination, which counts 2^32 to the turn. */
const MICRO_PER_UNIT = 360e6 / 4_294_967_296;

/** A date `YYYY-MM-DD` as a year and its fraction. */
function decimalYear(date: string): number {
  const year = Number(date.slice(0, 4));
  const start = Date.UTC(year, 0, 1);
  return year + (Date.parse(`${date}T00:00:00Z`) - start) / (Date.UTC(year + 1, 0, 1) - start);
}

/** The magnetic block of the manifest. */
export function magnetic(
  config: PackBuildConfig,
  framing: PackFraming,
): Result<PackManifest['magnetic'], DataError> {
  const { frame } = framing;
  const at = new Float64Array(2);
  const status = geodeticFromGridMm(
    packFrameOf(framing),
    frame.widthM * 500,
    frame.heightM * 500,
    at,
  );
  const year = decimalYear(config.builtOn);
  if (status !== GeoStatus.Ok || Number.isNaN(year)) {
    const message = 'builtOn: not a date';
    return err(new DataError('pack.config-invalid', { field: 'builtOn' }, { message }));
  }
  const model = wmmDeclination({ latDeg: at[0] ?? 0, lonDeg: at[1] ?? 0 }, 0, year);
  return ok({
    model: 'WMM2025',
    validUntil: VALID_UNTIL,
    evaluatedOn: config.builtOn,
    declinationMicroDeg: Math.round(model.declination * MICRO_PER_UNIT),
    annualChangeMicroDeg: Math.round(model.annualChange * MICRO_PER_UNIT),
  });
}
