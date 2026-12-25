/** What the map drew, written as SVG (M02-T104). */
import { expect, test } from 'vitest';
import { offsetLine } from './offset-line.ts';
import { linesIn, shapeNodes, type DrawnShape, type ShapeTools } from './shape-nodes.ts';

const TOOLS: ShapeTools = {
  prefix: 'p1-',
  stretch: 1.5,
  widthOf: (text) => text.length / 2,
  pictureOf: (name) => (name === 'none' ? null : { href: 'data:x', width: 12, height: 12 }),
};
const written = (shape: Partial<DrawnShape>): string =>
  shapeNodes(
    [
      {
        layerId: 'layer',
        type: 'line',
        paint: {},
        layout: {},
        geometry: { type: 'point', at: [10, 20] },
        thing: '7',
        ...shape,
      },
    ],
    TOOLS,
  ).join('');

test('each kind of shape keeps the look that the map drew it with', { tags: ['format'] }, () => {
  const line = {
    type: 'line',
    line: [
      [0, 0],
      [10, 0],
      [10, 10],
    ],
  } as const;
  const dashed = written({
    paint: {
      'line-width': 4,
      'line-color': 'rgba(26,63,154,0.5)',
      'line-dasharray': { from: [9, 9], to: [2, 1] },
    },
    geometry: line,
  });
  expect(dashed).toContain('d="M0 0L10 0L10 10"');
  expect(dashed).toContain('stroke="#1a3f9a" stroke-opacity="0.5"');
  expect(dashed).toContain('stroke-dasharray="12 6"');
  // Two lines beside a gap of 4, each 2 wide.
  const double = written({ paint: { 'line-width': 2, 'line-gap-width': 4 }, geometry: line });
  expect(double).toContain('d="M0 -3L13 -3L13 10"');
  expect(double).toContain('d="M0 3L7 3L7 10"');
  // The outer side of a round corner keeps its distance all the way round.
  const round = offsetLine(line.line, -3, true).slice(1, -1);
  expect(round.length).toBeGreaterThan(3);
  for (const [x, y] of round) expect(Math.hypot(x - 10, y)).toBeCloseTo(3);

  const area = written({
    type: 'fill',
    paint: { 'fill-pattern': { name: 'fill/red' }, 'fill-opacity': 0.25 },
    geometry: {
      type: 'area',
      rings: [
        [
          [0, 0],
          [9, 0],
          [9, 9],
          [0, 0],
        ],
      ],
    },
  });
  expect(area).toContain('<pattern id="p1-fill-red" width="18"');
  expect(area).toContain('d="M0 0L9 0L9 9Z" fill="url(#p1-fill-red)"');
  // The edge of a circle lies outside its radius.
  expect(
    written({ type: 'circle', paint: { 'circle-radius': 4, 'circle-stroke-width': 2 } }),
  ).toContain('r="5"');
});

test(
  'a text stands at its anchor, in lines, turned, and never as markup',
  { tags: ['security'] },
  () => {
    const text = written({
      type: 'symbol',
      layout: {
        'text-field': '<b>\nTwo',
        'text-size': 10,
        'text-anchor': 'left',
        'text-justify': 'auto',
        'text-offset': [1, 0],
        'text-rotate': 30,
      },
      paint: { 'text-halo-width': 2 },
    });
    expect(text).toContain('transform="translate(10 20) rotate(30)"');
    expect(text).toContain('text-anchor="start"');
    // Two lines of 12 round the middle; the foot of the letters lies 4.2 below the middle of a line.
    expect(text).toContain(
      '<tspan x="10" y="-1.8">&lt;b&gt;</tspan><tspan x="10" y="10.2">Two</tspan>',
    );
    // A text along a line that runs to the left is read from the other end.
    const along = written({
      type: 'symbol',
      layout: { 'text-field': 'Way', 'symbol-placement': 'line-center' },
      geometry: {
        type: 'line',
        line: [
          [100, 0],
          [0, 0],
        ],
      },
    });
    expect(along).toContain('d="M0 0L100 0"');
    expect(along).toContain('startOffset="50"');
    expect(linesIn('one two three', 4, (part) => part.length / 2)).toEqual(['one two', 'three']);
    expect(
      offsetLine(
        [
          [0, 0],
          [4, 0],
          [4, 4],
          [0, 4],
          [0, 0],
        ],
        1,
      ),
    ).toEqual([
      [1, 1],
      [3, 1],
      [3, 3],
      [1, 3],
      [1, 1],
    ]);
  },
);
