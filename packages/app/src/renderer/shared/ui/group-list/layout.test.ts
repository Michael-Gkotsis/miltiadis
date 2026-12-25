import { seededInts } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import { groupDropAt, HEADER_PX, inSight, placed, ROW_PX, rowDropAt, topOfRow } from './layout.ts';

test(
  'of a long list all that is in sight is drawn and little more, and a drop goes where its line shows',
  { tags: ['hot:view'] },
  () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const random = seededInts(seed);
      const groups = placed(
        Array.from({ length: 1 + random.below(5) }, (_, g) => ({
          id: `g${String(g)}`,
          rows: Array.from({ length: random.below(400) }, (_row, r) => `${String(g)}:${String(r)}`),
          canMove: true,
        })),
      );
      const last = groups.at(-1);
      if (last === undefined) throw new Error('there is always a group');
      const wholePx = last.topPx + HEADER_PX + last.rows.length * ROW_PX;
      const heightPx = 300 + random.below(500);
      const scrollPx = random.below(wholePx);
      const drawn = groups.flatMap((group) => {
        const { first, end } = inSight(group, scrollPx, heightPx);
        return group.rows.slice(first, end);
      });
      const seen = groups
        .flatMap(({ rows }) => rows)
        .filter((key) => {
          const top = topOfRow(groups, key) ?? -1;
          return top + ROW_PX > scrollPx && top < scrollPx + heightPx;
        });
      expect(drawn).toEqual(expect.arrayContaining(seen));
      expect(drawn.length).toBeLessThanOrEqual(seen.length + 6 * groups.length);

      const yPx = random.below(wholePx);
      const drop = rowDropAt(groups, yPx);
      if (drop?.of !== 'row') throw new Error('a row can always be put somewhere');
      const group = groups.find(({ id }) => id === drop.groupId);
      if (group === undefined) throw new Error('it goes into a group that is there');
      const endPx = group.topPx + HEADER_PX + group.rows.length * ROW_PX;
      const beforePx = drop.beforeKey === null ? endPx : topOfRow(groups, drop.beforeKey);
      expect(drop.linePx).toBe(beforePx);
      // Never farther than half a row from the hand, but for a header, which stands for the end.
      if (yPx >= group.topPx + HEADER_PX)
        expect(Math.abs(drop.linePx - yPx)).toBeLessThanOrEqual(ROW_PX / 2);
    }
    // What is in no group stays last: no group is put behind it.
    const some = placed([
      { id: 'a', rows: ['1'], canMove: true },
      { id: 'b', rows: ['2'], canMove: true },
      { id: 'none', rows: ['3'], canMove: false },
    ]);
    expect.soft(groupDropAt(some, 0)).toMatchObject({ beforeId: 'a' });
    expect
      .soft(groupDropAt(some, 10_000))
      .toMatchObject({ beforeId: null, linePx: some[2]?.topPx });
    expect.soft(groupDropAt(placed([]), 0)).toBeNull();
  },
);
