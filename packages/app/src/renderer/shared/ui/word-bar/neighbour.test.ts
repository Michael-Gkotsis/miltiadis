import { expect, test } from 'vitest';
import { neighbourOf, type Direction } from './neighbour.ts';

const tile = (column: number, row: number, height = 56) => ({
  bounds: { left: column * 104, top: row * 60, width: 100, height },
});

test('an arrow goes to the place that a planner sees there', { tags: ['hot:view'] }, () => {
  // As the card Measure: four tiles, one under them, four higher ones, and a row over the whole width.
  const places = [
    ...[0, 1, 2, 3].map((column) => tile(column, 0)),
    tile(0, 1),
    ...[0, 1, 2, 3].map((column) => tile(column, 2, 70)),
    { bounds: { left: 0, top: 220, width: 412, height: 44 } },
  ];
  const goes = (from: number, ...ways: Direction[]) =>
    ways.reduce<number | null>(
      (at, way) => (at === null ? null : neighbourOf(places, at, way)),
      from,
    );

  expect(goes(0, 'right', 'right')).toBe(2);
  expect(goes(2, 'left')).toBe(1);
  // Past the edge there is none: the bar then opens the card beside this one, or closes it.
  expect([goes(3, 'right'), goes(4, 'right'), goes(0, 'left'), goes(1, 'up')]).toEqual(
    Array(4).fill(null),
  );
  // Down goes to the next row, also from the far end of a full row to a short one.
  expect(goes(0, 'down')).toBe(4);
  expect(goes(3, 'down')).toBe(4);
  expect(goes(4, 'down')).toBe(5);
  // A tile and a row that begin at other heights and widths still lie under one another.
  expect(goes(8, 'down')).toBe(9);
  expect(goes(9, 'down')).toBe(null);
  expect([5, 6, 7, 8]).toContain(goes(9, 'up'));
});

test('an arrow down stays in its half of a card', { tags: ['hot:view'] }, () => {
  // As the card Project: rows at the left, and choices of other heights at the right.
  const rows = [0, 1, 2].map((row) => ({
    bounds: { left: 0, top: row * 44, width: 260, height: 44 },
  }));
  const choices = [0, 1].map((row) => ({
    bounds: { left: 280, top: 20 + row * 60, width: 240, height: 56 },
    half: 'choices',
  }));
  const places = [...rows, ...choices];

  expect([neighbourOf(places, 0, 'down'), neighbourOf(places, 1, 'down')]).toEqual([1, 2]);
  expect([neighbourOf(places, 2, 'down'), neighbourOf(places, 3, 'up')]).toEqual([null, null]);
  expect(neighbourOf(places, 3, 'down')).toBe(4);
  // Sideways reaches the other half from every row, also from one with nothing at its own height.
  expect([0, 1, 2].map((row) => neighbourOf(places, row, 'right'))).toEqual([3, 3, 4]);
  expect(neighbourOf(places, 4, 'left')).toBe(2);
  expect(neighbourOf(places, 4, 'right')).toBe(null);
});
