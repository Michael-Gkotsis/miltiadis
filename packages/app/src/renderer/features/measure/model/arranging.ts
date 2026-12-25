/**
 * What is done to whole drawings, one or several at a time (ADR-0074).
 *
 * @remarks
 * Owns: which drawings an action takes, and what is chosen after it.
 * Does not own: how a drawing changes (`../lib/changes.ts`) or the list and its undo
 * (`drawings.ts`).
 * Runs in: Electron renderer.
 *
 * Each action is one step of the undo, however many drawings it takes. A locked drawing stays as it is.
 */
import type { Geodetic } from '@miltiadis/domain';
import {
  carried,
  connected,
  converted,
  factorWithin,
  middleOf,
  ordered,
  partedAt,
  placesAlong,
  sizedBy,
  turnedBy,
} from '../lib/changes.ts';
import { off } from '../lib/figures.ts';
import type { Drawings } from './drawings-part.ts';
import type { MeasureKind } from './kinds.ts';
import { firstLookOf, type Look } from './look.ts';
import { FIGURE_STYLE, FIRST_MARKER, type Measurement } from './measurement.ts';
import { fitting } from './own-types.ts';
import type { Desk } from './desk.ts';
import type { Selecting } from './selecting.ts';

/** How far a copy lies from what it was made of: far enough to be seen and taken. */
const COPY_PX = 24;
const TO_THE_SOUTH_EAST = 135;

type Ids = readonly number[];
type Alter = (measurement: Measurement) => Measurement;

export interface Arranging {
  /** Changes each of `ids` that is not locked; changes that follow at once with the same `key` are one. */
  readonly alter: (ids: Ids, to: Alter, key?: string) => void;
  /** Gives them these parts of a look; each keeps the rest of its own. */
  readonly look: (ids: Ids, parts: Partial<Look>) => void;
  /** Puts them in the group `name`; an empty name takes them out of any. */
  readonly group: (ids: Ids, name: string) => void;
  readonly remove: (ids: Ids) => void;
  readonly lock: (ids: Ids, isOn: boolean) => void;
  /** Puts copies beside `ids` and chooses them. */
  readonly duplicate: (ids: Ids) => void;
  /** Turns them about their common middle, clockwise in degrees. */
  readonly turn: (ids: Ids, deg: number) => void;
  /** Makes them `factor` times as large about their common middle. */
  readonly size: (ids: Ids, factor: number) => void;
  /** Moves them so that their common middle is at `to`. */
  readonly moveTo: (ids: Ids, to: Geodetic) => void;
  readonly order: (ids: Ids, to: 'front' | 'back') => void;
  /** Parts a line in two at one of its points; false where it cannot be. */
  readonly split: (id: number, at: Geodetic) => boolean;
  /** Makes one line of two, at the ends that lie nearest; false where it cannot be. */
  readonly connect: (ids: Ids) => boolean;
  readonly convert: (ids: Ids, kind: MeasureKind) => void;
  /** Puts a marker at every `everyM` metres along a line, in one group that `group` names. */
  readonly markAlong: (id: number, everyM: number, words: AlongWords) => void;
}

export interface AlongWords {
  readonly group: string;
  readonly labelOf: (metres: number) => string;
}

export function createArranging(
  { store, drawings: { newId }, setList }: Desk,
  { pickAll }: Selecting,
  /** UNITS: metres to a pixel of the present view. */
  metresPerPx: () => number,
): Arranging {
  const all = (): Drawings => store.getState().committed;
  const free = (ids: Ids): Drawings =>
    all().filter((each) => ids.includes(each.id) && !each.isLocked);

  const alter = (ids: Ids, to: Alter, key: string | null = null): void => {
    const next = all().map((each) => (ids.includes(each.id) && !each.isLocked ? to(each) : each));
    setList(next, {}, key);
  };
  /** Alters them about the middle of them all. */
  const about = (ids: Ids, to: (each: Measurement, centre: Geodetic) => Measurement): void => {
    const centre = middleOf(free(ids));
    if (centre !== undefined) alter(ids, (each) => to(each, centre));
  };

  return {
    alter,
    look(ids, parts) {
      const key = `look ${Object.keys(parts).join(' ')} ${ids.join(' ')}`;
      alter(ids, (each) => ({ ...each, look: { ...each.look, ...parts } }), key);
    },
    group(ids, name) {
      const group = name === '' ? null : name;
      alter(ids, (each) => ({ ...each, group }), `group ${ids.join(' ')}`);
    },
    remove(ids) {
      const gone = new Set(free(ids).map(({ id }) => id));
      if (gone.size === 0) return;
      setList(all().filter(({ id }) => !gone.has(id)));
      pickAll(ids.filter((id) => !gone.has(id)));
    },
    lock(ids, isOn) {
      setList(all().map((each) => (ids.includes(each.id) ? { ...each, isLocked: isOn } : each)));
    },
    duplicate(ids) {
      const metres = COPY_PX * metresPerPx();
      const copies = all()
        .filter(({ id }) => ids.includes(id))
        .map((each) => {
          const [from] = each.points;
          const moved =
            from === undefined ? each : carried(each, from, off(from, TO_THE_SOUTH_EAST, metres));
          return { ...moved, id: newId(), isLocked: false };
        });
      setList([...all(), ...copies]);
      pickAll(copies.map(({ id }) => id));
    },
    turn(ids, deg) {
      about(ids, (each, centre) => turnedBy(each, centre, deg));
    },
    size(ids, factor) {
      const centre = middleOf(free(ids));
      if (centre === undefined) return;
      const within = factorWithin(free(ids), centre, factor);
      alter(ids, (each) => sizedBy(each, centre, within));
    },
    moveTo(ids, to) {
      about(ids, (each, centre) => carried(each, centre, to));
    },
    order(ids, to) {
      setList(ordered(all(), new Set(ids), to));
    },
    split(id, at) {
      const found = free([id])[0];
      const parts = found === undefined ? null : partedAt(found, at);
      if (parts === null) return false;
      const [first, rest] = parts;
      const second = { ...rest, id: newId() };
      setList(all().flatMap((each) => (each.id === id ? [first, second] : [each])));
      pickAll([id]);
      return true;
    },
    connect(ids) {
      const [first, second, ...others] = free(ids);
      if (first === undefined || second === undefined || others.length > 0) return false;
      const one = connected(first, second);
      if (one === null) return false;
      setList(
        all().flatMap((each) => {
          if (each.id === second.id) return [];
          return [each.id === first.id ? one : each];
        }),
      );
      pickAll([first.id]);
      return true;
    },
    convert(ids, kind) {
      const { ownTypes } = store.getState();
      alter(ids, (each) => fitting(converted(each, kind), ownTypes));
    },
    markAlong(id, everyM, { group, labelOf }) {
      const line = all().find((each) => each.id === id);
      if (line === undefined) return;
      const markers = placesAlong(line, everyM).map((at, i): Measurement => ({
        id: newId(),
        kind: 'marker',
        label: labelOf((i + 1) * everyM),
        labelStyle: FIGURE_STYLE,
        paint: line.paint ?? 'black',
        look: firstLookOf('marker'),
        hasFigures: false,
        extent: null,
        marker: { ...FIRST_MARKER, sizePx: 16 },
        points: [at],
        branches: [],
        shape: 'straight',
        bends: [],
        ways: [],
        rings: [],
        group,
        typeId: null,
        isLocked: false,
      }));
      if (markers.length === 0) return;
      setList([...all(), ...markers]);
      pickAll(markers.map((each) => each.id));
    },
  };
}
