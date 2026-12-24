/**
 * The geodesy that runs while a planner moves the pointer or the map (M1 plan 5.1): transverse
 * Mercator forward, an MGRS reference as text, the geodesic between two points and the grid of an
 * 8 by 5 km view at 100 m.
 *
 * @remarks
 * Owns: the inputs, spread by index so that every process has the same, and the digest of the
 * outputs, which every process must give.
 * Does not own: the functions (`@miltiadis/domain`).
 * Runs in: Node 24 and 26 only.
 */
import { createHash } from 'node:crypto';
import {
  geodesicInverse,
  mgrsFromGeodetic,
  mgrsToText,
  referenceGridLines,
  tmForward,
  type Geodetic,
  type MgrsGridBuffers,
} from '@miltiadis/domain';
import type { TimedCase } from '../registry.ts';

/** Calls of one timed run, so that a run is long enough to be timed. */
const CALLS = 1024;
const NS_PER_MS = 1e6;

/** Places of the fictional frame, about 90 by 110 km round 38° N 23.6° E, in a fixed order. */
const places = (): Geodetic[] =>
  Array.from({ length: CALLS }, (_, i) => ({
    latDeg: 37.5 + ((i * 37) % CALLS) / CALLS,
    lonDeg: 23.1 + ((i * 101) % CALLS) / CALLS,
  }));

const digest = (text: string): string => createHash('sha256').update(text).digest('hex');

/** A case of `CALLS` calls a run, whose value is the nanoseconds of one. */
function perCall(
  id: string,
  call: (from: Geodetic, to: Geodetic) => string,
  expectedChecksum: string,
): TimedCase<{ places: Geodetic[]; last: string[] }> {
  return {
    kind: 'timed',
    id,
    budgetIds: [id],
    runtime: 'node',
    kernelSet: 'none',
    unit: 'ns',
    expectedChecksum,
    setup: () => Promise.resolve({ places: places(), last: new Array<string>(CALLS).fill('') }),
    run(state) {
      for (const [i, from] of state.places.entries()) {
        state.last[i] = call(from, state.places[(i + 1) % CALLS] ?? from);
      }
      return state.last[0]?.length ?? 0;
    },
    checksum: (state) => digest(state.last.join('\n')),
    toValue: (latencyMs) => (latencyMs * NS_PER_MS) / CALLS,
  };
}

/** UNITS: the layout of `tmForward`. */
const projected = new Float64Array(4);

const forward = perCall(
  'geo.tm.forward',
  ({ latDeg, lonDeg }) => {
    tmForward(21, false, latDeg, lonDeg, projected);
    return `${String(projected[0])} ${String(projected[1])}`;
  },
  'b37bd7ba7a011ee23082f6007ac72d919634455f1e85d466b382a4a395fec838',
);

const format = perCall(
  'geo.mgrs.format',
  (place) => {
    const found = mgrsFromGeodetic(place, 5);
    return found.ok ? mgrsToText(found.value, true) : found.error.code;
  },
  '6ad2acbc23eaf120abfc6943f4314ad50cb0c1fe664dca106a18590725d503fb',
);

const inverse = perCall(
  'geo.geodesic.inverse',
  (from, to) => {
    const line = geodesicInverse(from, to);
    return line.ok ? String(line.value.distanceM) : line.error.code;
  },
  'e3eb4561435569a9d76c0f2f83a8559b0579850e2b85248167f42adef70d0628',
);

/** A view of 8 km by 5 km round 38.5° N 23.6° E, inside one zone. */
const VIEW = { west: 23.5543, south: 38.4775, east: 23.6457, north: 38.5225 };

const grid: TimedCase<{ buffers: MgrsGridBuffers; vertices: number }> = {
  kind: 'timed',
  id: 'geo.mgrs-grid.view-8x5km-100m',
  budgetIds: ['geo.mgrs-grid.view-8x5km-100m'],
  runtime: 'node',
  kernelSet: 'none',
  unit: 'ms',
  expectedChecksum: '9ac73c752e2c2d02274a522faecb65c916ea81658475b23184c5eb2ef95a0075',
  setup: () =>
    Promise.resolve({
      buffers: { coords: new Float64Array(0), lineStart: new Uint32Array(0), labels: [] },
      vertices: 0,
    }),
  run(state) {
    state.vertices = referenceGridLines('wgs84-mgrs', VIEW, 15, state.buffers).vertices;
    return state.vertices;
  },
  checksum: ({ buffers, vertices }) =>
    digest(Array.from(buffers.coords.subarray(0, 2 * vertices)).join(' ')),
  toValue: (latencyMs) => latencyMs,
};

export const geoCases = [forward, format, inverse, grid];
