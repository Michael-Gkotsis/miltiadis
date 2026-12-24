/**
 * The instance buffer of the point layer: its layout and the writing of one instance
 * (M1 plan 3.10; `docs/formats/point-instance-buffer.md`).
 *
 * @remarks
 * Owns: the layout, its flags and headings, and writing an instance from places in the grid of a
 * terrain pack.
 * Does not own: the lattice (`mercator-grid.ts`) or the two ways to draw the buffer
 * (`instanced-layer.ts`, `geojson-path.ts`).
 * Runs in: Electron renderer. No DOM.
 *
 * UNITS: 24 bytes per instance, little-endian:
 *   prev.xy f32 x 2 | curr.xy f32 x 2 | prevHeading u16 | currHeading u16 | icon u8 | flags u8 |
 *   padding u16, zero. Positions are Web Mercator world units less the layer's origin. A heading is a
 *   binary angle, 65,536 per turn, clockwise from true north.
 *
 * PERF: two lattice readings and eight writes an instance, with no allocation.
 * Bench: map.r1000.path-b.frame.scripted-60hz.p95
 */
import type { MercatorGrid, WorldPoint } from './mercator-grid.ts';

export const INSTANCE_BYTES = 24;

/** UNITS: the byte of each field within an instance. */
export const INSTANCE_FIELD = {
  prev: 0,
  curr: 8,
  prevHeading: 16,
  currHeading: 18,
  icon: 20,
  flags: 21,
  padding: 22,
} as const;

/** Flag bit: the instance stands at `curr` for the whole tick. */
export const FLAG_NO_INTERPOLATION = 1;
/** Flag bit: the instance is not drawn. */
export const FLAG_HIDDEN = 2;

const TURN = 65_536;

/** One instance as its producer knows it: places in grid millimetres, headings from grid north. */
export interface PointInstance {
  readonly prevEastMm: number;
  readonly prevNorthMm: number;
  readonly eastMm: number;
  readonly northMm: number;
  /** A binary angle, 65,536 per turn, clockwise from grid north. */
  readonly prevHeading: number;
  readonly heading: number;
  /** 0 to 3, a picture of the layer's atlas. */
  readonly icon: number;
  readonly flags: number;
}

export interface InstanceWriter {
  /** The bytes of one instance, for the size of a tick's buffer. */
  readonly instanceBytes: number;
  /** The place that every position of the buffer is an offset from. */
  readonly origin: WorldPoint;
  /** Writes `instance` as the `index`-th of `into`, which the caller owns. */
  write(into: DataView, index: number, instance: PointInstance): void;
}

export function createInstanceWriter(grid: MercatorGrid): InstanceWriter {
  const place = new Float64Array(2);
  const north = new Float64Array(2);
  const { eastMm, northMm, widthMm, heightMm } = grid.rect;
  grid.offset(eastMm + widthMm / 2, northMm + heightMm / 2, place);
  grid.offset(eastMm + widthMm / 2, northMm + heightMm / 2 + 1_000_000, north);
  // Grid north leans from true north by the convergence, taken once at the middle of the rectangle.
  const lean = Math.atan2((north[0] ?? 0) - (place[0] ?? 0), (place[1] ?? 0) - (north[1] ?? 0));
  const leanTurns = (lean / (2 * Math.PI)) * TURN;
  const fromTrueNorth = (heading: number): number => Math.round(heading + leanTurns + TURN) % TURN;

  return {
    instanceBytes: INSTANCE_BYTES,
    origin: grid.origin,
    write(into, index, instance) {
      const at = index * INSTANCE_BYTES;
      grid.offset(instance.prevEastMm, instance.prevNorthMm, place);
      into.setFloat32(at + INSTANCE_FIELD.prev, place[0] ?? 0, true);
      into.setFloat32(at + INSTANCE_FIELD.prev + 4, place[1] ?? 0, true);
      grid.offset(instance.eastMm, instance.northMm, place);
      into.setFloat32(at + INSTANCE_FIELD.curr, place[0] ?? 0, true);
      into.setFloat32(at + INSTANCE_FIELD.curr + 4, place[1] ?? 0, true);
      into.setUint16(at + INSTANCE_FIELD.prevHeading, fromTrueNorth(instance.prevHeading), true);
      into.setUint16(at + INSTANCE_FIELD.currHeading, fromTrueNorth(instance.heading), true);
      into.setUint8(at + INSTANCE_FIELD.icon, instance.icon);
      into.setUint8(at + INSTANCE_FIELD.flags, instance.flags);
      into.setUint16(at + INSTANCE_FIELD.padding, 0, true);
    },
  };
}
