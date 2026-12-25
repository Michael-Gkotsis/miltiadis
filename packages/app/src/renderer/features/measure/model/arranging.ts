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
import { openGroup } from './in-groups.ts';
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
  /** Puts them in a group, or with `null` in none. */
  readonly group: (ids: Ids, groupId: number | null) => void;
  /** Puts them in a group, or in none, before another drawing in the order of the list, or last. */
  readonly place: (ids: Ids, groupId: number | null, beforeId: number | null) => void;
  /** Makes a group of them, or one with nothing in it; gives its id. */
  readonly newGroup: (ids: Ids, name: string) => number;
  readonly remove: (ids: Ids) => void;
  readonly lock: (ids: Ids, isOn: boolean) => void;
  /** Puts copies beside `ids` and chooses them. */
  readonly duplicate: (ids: Ids) => void;
  /** Puts copies of `drawings` so that their common middle is at `to`, and chooses them. */
  readonly paste: (drawings: Drawings, to: Geodetic) => void;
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
  { store, drawings: { newId, groups, inOneStep }, isLocked, setList }: Desk,
  { pickAll }: Selecting,
  /** UNITS: metres to a pixel of the present view. */
  metresPerPx: () => number,
): Arranging {
  const all = (): Drawings => store.getState().committed;
  const free = (ids: Ids): Drawings =>
    all().filter((each) => ids.includes(each.id) && !isLocked(each.id));

  const alter = (ids: Ids, to: Alter, key: string | null = null): void => {
    const next = all().map((each) =>
      ids.includes(each.id) && !isLocked(each.id) ? to(each) : each,
    );
    setList(next, {}, key);
  };
  /** Alters them about the middle of them all. */
  const about = (ids: Ids, to: (each: Measurement, centre: Geodetic) => Measurement): void => {
    const centre = middleOf(free(ids));
    if (centre !== undefined) alter(ids, (each) => to(each, centre));
  };

  /** Puts `drawings`, copies of others, on the map and chooses them. */
  const add = (drawings: Drawings): void => {
    const copies = drawings.map((each) => ({
      ...each,
      id: newId(),
      isLocked: false,
      isHidden: false,
      groupId: openGroup(groups.list(), each.groupId),
    }));
    setList([...all(), ...copies]);
    pickAll(copies.map(({ id }) => id));
  };

  return {
    alter,
    look(ids, parts) {
      const key = `look ${Object.keys(parts).join(' ')} ${ids.join(' ')}`;
      alter(ids, (each) => ({ ...each, look: { ...each.look, ...parts } }), key);
    },
    group(ids, groupId) {
      alter(ids, (each) => ({ ...each, groupId }));
    },
    place(ids, groupId, beforeId) {
      const moved = free(ids).map((each) => ({ ...each, groupId }));
      if (moved.length === 0) return;
      const gone = new Set(moved.map(({ id }) => id));
      // Before one of those that are moved is before what comes after them.
      const list = all();
      const from = beforeId === null ? -1 : list.findIndex(({ id }) => id === beforeId);
      const before = from < 0 ? undefined : list.slice(from).find(({ id }) => !gone.has(id));
      const others = list.filter(({ id }) => !gone.has(id));
      const at = before === undefined ? others.length : others.indexOf(before);
      setList([...others.slice(0, at), ...moved, ...others.slice(at)]);
    },
    newGroup(ids, name) {
      let made = 0;
      inOneStep(() => {
        made = groups.add(name);
        alter(ids, (each) => ({ ...each, groupId: made }));
      });
      return made;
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
      add(
        all()
          .filter(({ id }) => ids.includes(id))
          .map((each) => {
            const [from] = each.points;
            return from === undefined
              ? each
              : carried(each, from, off(from, TO_THE_SOUTH_EAST, metres));
          }),
      );
    },
    paste(drawings, to) {
      const centre = middleOf(drawings);
      if (centre !== undefined) add(drawings.map((each) => carried(each, centre, to)));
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
        groupId: null,
        typeId: null,
        isLocked: false,
      }));
      if (markers.length === 0) return;
      inOneStep(() => {
        const groupId = groups.add(group);
        setList([...all(), ...markers.map((each) => ({ ...each, groupId }))]);
      });
      pickAll(markers.map((each) => each.id));
    },
  };
}
