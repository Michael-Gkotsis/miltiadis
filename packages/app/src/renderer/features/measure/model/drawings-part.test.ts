import type { Geodetic } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { createProjectDocument } from '@/entities/map-project/index.ts';
import { createDrawings } from './drawings.ts';
import { DRAWINGS_PART, type DrawnInProject } from './drawings-part.ts';
import { firstLookOf } from './look.ts';
import { TEXT_STYLE, type Extent, type Measurement, type Way } from './measurement.ts';

const at = (lonDeg: number, latDeg = 38): Geodetic => ({ latDeg, lonDeg });
const [A, B, C] = [at(24.123_456_78), at(24.2), at(-179.5, -38)];
const PACK = 'a'.repeat(64);

const drawing = (id: number, more: Partial<Measurement>): Measurement => ({
  id,
  kind: 'line',
  label: '',
  labelStyle: TEXT_STYLE,
  paint: null,
  look: firstLookOf('line'),
  hasFigures: false,
  extent: null,
  marker: null,
  points: [A, B],
  branches: [],
  shape: 'straight',
  bends: [],
  ways: [],
  rings: [],
  groupId: null,
  typeId: null,
  isLocked: false,
  ...more,
});
const sized = (id: number, kind: Measurement['kind'], extent: Extent): Measurement =>
  drawing(id, { kind, extent, points: kind === 'corridor' ? [A, B] : [A] });
const road: Way = { a: A, b: B, points: [A, C, B], isRoad: true };
const tooLong: Way = { a: B, b: C, points: [B, C], isRoad: false, isTooLong: true };

const DRAWN: DrawnInProject = {
  committed: [
    drawing(1, { shape: 'roads', points: [A, B, C], ways: [road, tooLong], branches: [[B, C]] }),
    drawing(2, { bends: [{ a: A, b: B, via: C }], shape: 'curved', isHidden: true, groupId: 1 }),
    sized(3, 'rectangle', { kind: 'box', lengthM: 1200.5, widthM: 300, turnDeg: 45.5 }),
    sized(4, 'sector', { kind: 'sector', fromDeg: 350, toDeg: 20, nearM: 0, farM: 800 }),
    sized(5, 'corridor', { kind: 'strip', widthM: 100, headM: null }),
    drawing(6, { kind: 'marker', points: [A], marker: { icon: 'number', sizePx: 28, number: 7 } }),
    drawing(7, {
      kind: 'rings',
      points: [C],
      typeId: 1,
      isLocked: true,
      rings: [{ radiusM: 500, paint: 'red', label: 'near' }],
    }),
    drawing(8, { kind: 'text', points: [B], label: 'Γέφυρα\nford' }),
  ],
  ownTypes: [
    {
      id: 1,
      name: 'Ford',
      meaning: 'Can be crossed',
      kind: 'line',
      paint: 'blue',
      look: firstLookOf('line'),
      labelStyle: TEXT_STYLE,
      marker: null,
    },
  ],
  lastId: 12,
  lastTypeId: 3,
  waysPack: PACK,
};

/** What a project that was saved with `state` opens with. */
function reopened(state: DrawnInProject): DrawnInProject {
  const entry = DRAWINGS_PART.write(state);
  if (entry === null) throw new Error('Nothing was saved.');
  const read = DRAWINGS_PART.read(entry.data);
  if (!read.ok) throw new Error(read.error.code);
  return read.value;
}

test(
  'a drawing of every form comes back as it was, and one with figures out of range is saved all the same',
  { tags: ['format'] },
  () => {
    expect(reopened(DRAWN)).toEqual(DRAWN);
    expect(DRAWINGS_PART.write(DRAWINGS_PART.empty)).toBeNull();

    const odd = [
      drawing(1, { kind: 'text', points: [A], label: ' ' }),
      drawing(2, {
        points: [at(180.000_000_001, 90.000_000_001)],
        label: `${'x'.repeat(19_999)}😀`,
        labelStyle: { ...TEXT_STYLE, sizePx: 12.4, turnDeg: -90 },
      }),
      sized(3, 'circle', { kind: 'box', lengthM: 1e12, widthM: 1e12, turnDeg: 359.999_9 }),
    ];
    const { committed } = reopened({ ...DRAWN, committed: odd });
    expect(committed.map(({ id }) => id)).toEqual([2, 3]);
    expect(committed[0]?.points).toEqual([at(180, 90)]);
    expect(committed[0]?.labelStyle).toEqual({ ...TEXT_STYLE, sizePx: 12, turnDeg: 270 });
    expect(committed[1]?.extent).toMatchObject({ lengthM: 40_100_000, turnDeg: 0 });
  },
);

test(
  'the course along the roads of one pack is not shown on another, also not after an undo',
  { tags: ['hot:view'] },
  () => {
    const document = createProjectDocument();
    const drawings = createDrawings(document);
    const ways = () => drawings.store.getState().committed[0]?.ways;
    drawings.setPack(PACK);
    document.load(new Map([[DRAWINGS_PART.path, DRAWN]]));
    expect(ways()).toEqual([road, tooLong]);

    drawings.apply({
      recipe: ({ committed, ownTypes }) => ({ committed: committed.slice(0, 1), ownTypes }),
    });
    drawings.setPack('b'.repeat(64));
    expect(ways()).toEqual([]);
    document.undo();
    expect(drawings.store.getState().committed).toHaveLength(8);
    expect(ways()).toEqual([]);
  },
);
