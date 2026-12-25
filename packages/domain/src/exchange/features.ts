/**
 * What a file of another map program holds, whatever its format (`docs/plans/map-finish.md` section 3).
 *
 * @remarks
 * Owns: `MapFeature`, `MapFeatures`, the limits, and collecting features while a file is read.
 * Does not own: the formats (beside it), or how a feature becomes a drawing (the application).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: the file comes from another person's machine. Names and notes stay plain text, and the counts
 * are limited while the file is read (STD-SEC-09).
 */
import { abs } from '../det-math/exact.ts';

/** Why a file was refused as a whole. */
export type ExchangeFault =
  | 'too-large'
  | 'encoding'
  | 'damaged'
  /** It declares a document type or entities. */
  | 'doctype'
  /** It is whole, but of another kind. */
  | 'not-this-format'
  /** Its coordinates are not on WGS 84. */
  | 'other-system';

/** UNITS: bytes. */
export const EXCHANGE_MAX_BYTES: number = 32 * 1024 * 1024;
const MAX_FEATURES = 5000;
const MAX_POINTS = 500_000;

/** A place on WGS 84, in 10^-8 degree. */
export interface PlaceE8 {
  readonly latE8: number;
  readonly lonE8: number;
}

/** One point, line or area. */
export interface MapFeature {
  readonly shape: 'point' | 'line' | 'area';
  /** One for a point, two or more for a line; for an area the corners, the first not repeated. */
  readonly points: readonly PlaceE8[];
  readonly name: string;
  /** Plain text, or the text of a description with its markup as it was written. */
  readonly note: string;
  /** `#rrggbb`; null for none given. */
  readonly stroke: string | null;
  readonly fill: string | null;
  /** The fields of a drawing of this application, by name; null for a feature of another program. */
  readonly own: Readonly<Record<string, unknown>> | null;
}

/** What a file holds. */
export interface MapFeatures {
  readonly features: readonly MapFeature[];
  /** What cannot be a drawing, in the order of the file. */
  readonly leftOut: readonly {
    readonly name: string;
    /** `no-place`: without coordinates that can be read. */
    readonly why: 'picture' | 'link' | 'model' | 'no-place';
  }[];
  /** An area had holes, which a drawing has not. */
  readonly hasHoles: boolean;
}

/** What is written to a file. */
export interface MapFeaturesToWrite {
  readonly title: string;
  /** The marking of the project; empty for none. */
  readonly marking: string;
  readonly features: readonly MapFeature[];
}

const isPlace = ({ latE8, lonE8 }: PlaceE8): boolean =>
  abs(latE8) <= 9_000_000_000 && abs(lonE8) <= 18_000_000_000;

const isSame = (a: PlaceE8 | undefined, b: PlaceE8 | undefined): boolean =>
  a !== undefined && a.latE8 === b?.latE8 && a.lonE8 === b.lonE8;

type Look = Omit<MapFeature, 'shape' | 'points'>;

/** Gathers what a reader finds. */
export interface Gatherer {
  /** Adds one shape; a null among the places is one that could not be read. */
  readonly add: (
    shape: MapFeature['shape'],
    places: readonly (PlaceE8 | null)[],
    look: Look,
  ) => void;
  readonly leaveOut: (name: string, why: MapFeatures['leftOut'][number]['why']) => void;
  readonly noteHole: () => void;
  /** Null when there is more in the file than is read. */
  readonly result: () => MapFeatures | null;
}

/** Makes an empty one. */
export function createGatherer(): Gatherer {
  const features: MapFeature[] = [];
  const leftOut: MapFeatures['leftOut'][number][] = [];
  let hasHoles = false;
  let points = 0;
  let isTooMuch = false;
  return {
    add(shape, places, look) {
      points += places.length;
      isTooMuch ||= points > MAX_POINTS || features.length >= MAX_FEATURES;
      if (isTooMuch) return;
      const kept: PlaceE8[] = [];
      let isWhole = true;
      for (const place of places) {
        if (place === null || !isPlace(place)) isWhole = false;
        else if (!isSame(place, kept.at(-1))) kept.push(place);
      }
      if (shape === 'area' && kept.length > 1 && isSame(kept[0], kept.at(-1))) kept.pop();
      const least = { point: 1, line: 2, area: 3 }[shape];
      // A shape with a place left out would be another shape.
      if (!isWhole || kept.length < least) leftOut.push({ name: look.name, why: 'no-place' });
      else features.push({ shape, points: kept, ...look });
    },
    leaveOut(name, why) {
      isTooMuch ||= leftOut.length >= MAX_FEATURES;
      if (!isTooMuch) leftOut.push({ name, why });
    },
    noteHole() {
      hasHoles = true;
    },
    result: () => (isTooMuch ? null : { features, leftOut, hasHoles }),
  };
}
