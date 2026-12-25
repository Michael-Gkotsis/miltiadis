/** What stands on a picture beside the map (M02-T104). */
import { expect, test } from 'vitest';
import type { FrameChart } from './chart-marks.ts';
import { frameMarks, type Frame } from './frame-marks.ts';
import type { Mark } from './mark.ts';

const measure = (text: string, size: number): number => text.length * size * 0.5;
const CREDIT = 'heights © their maker, roads © their mappers; '.repeat(8).trim();
const FRAME: Frame = {
  widthPx: 1920,
  heightPx: 1080,
  title: null,
  marking: null,
  scale: null,
  credits: [CREDIT],
};
const SCALE = { metresPerDot: 7, bearingDeg: 0, north: 'N', lengthText: () => '1 km' };
/** A hill of 100 m between 200 m and 300 m, with a gap in its heights. */
const HILL: FrameChart = {
  name: 'P'.repeat(300),
  groundMm: [200_000, 300_000, 250_000, null, 200_000],
  heightText: (mm) => `${String(mm / 1000)} m`,
  length: '4 km',
  from: 0,
  to: 1,
  tip: null,
  hasRest: false,
  opacity: 1,
};
const wordsOf = (marks: readonly Mark[]): string =>
  marks.map((mark) => (mark.kind === 'text' ? mark.text : '')).join(' ');

test('the credits are whole on every frame, and nothing leaves it', { tags: ['format'] }, () => {
  for (const [widthPx, heightPx] of [
    [1920, 1080],
    [3840, 2160],
    [1080, 1080],
    [720, 1280],
  ] as const) {
    const marks = frameMarks(
      {
        ...FRAME,
        widthPx,
        heightPx,
        title: 'T'.repeat(300),
        marking: 'M'.repeat(300),
        scale: SCALE,
        chart: HILL,
      },
      measure,
    );
    expect(wordsOf(marks)).toContain(CREDIT);
    const width = widthPx / (Math.min(widthPx, heightPx) / 1080);
    for (const mark of marks) {
      if (mark.kind === 'box') expect(mark.x + mark.width).toBeLessThanOrEqual(width + 0.01);
      if (mark.kind === 'text' && !mark.isMiddle) {
        expect(mark.x + mark.width).toBeLessThanOrEqual(width);
      }
    }
  }
});

test('the scale bar is as long as it says, in every size', { tags: ['format'] }, () => {
  for (const factor of [1, 2]) {
    const said: number[] = [];
    const marks = frameMarks(
      {
        ...FRAME,
        widthPx: 1920 * factor,
        heightPx: 1080 * factor,
        scale: {
          metresPerDot: 7 / factor,
          bearingDeg: 90,
          north: 'N',
          lengthText: (metres) => String(said.push(metres)),
        },
      },
      measure,
    );
    const line = marks.find((mark) => mark.kind === 'line')?.points ?? [];
    const bar = (line.at(-1)?.[0] ?? 0) - (line[0]?.[0] ?? 0);
    expect(said).toEqual([1000]);
    expect(bar * 7).toBeCloseTo(1000);
    // East is up, so north is to the left.
    const [tip, , tail] = marks.find((mark) => mark.kind === 'shape')?.points ?? [];
    expect(tip?.[0]).toBeLessThan(tail?.[0] ?? 0);
    expect(tip?.[1]).toBeCloseTo(tail?.[1] ?? 0);
  }
});

test('a profile rises to scale, as far as the line has come', { tags: ['format'] }, () => {
  const groundAt = (to: number) =>
    frameMarks({ ...FRAME, chart: { ...HILL, to, tip: to } }, measure).flatMap((mark) =>
      mark.kind === 'line' && mark.color !== '#ffffff' ? [mark.points] : [],
    );
  const [rise = [], ...others] = groundAt(1);
  // The last known height stands alone behind the gap, and no line is drawn over the gap.
  expect(others).toEqual([]);
  const [[x0, y0] = [0, 0], [x1, y1] = [0, 0], [x2, y2] = [0, 0]] = rise;
  expect(x2 - x1).toBeCloseTo(x1 - x0);
  expect((y0 - y2) / (y0 - y1)).toBeCloseTo(0.5);
  const words = wordsOf(frameMarks({ ...FRAME, chart: HILL }, measure));
  expect(words).toContain('300 m 200 m 4 km');
  // Half of the first stretch: half as far, and half as high.
  const [[, half] = []] = groundAt(0.125);
  expect(half?.[0]).toBeCloseTo((x0 + x1) / 2);
  expect(half?.[1]).toBeCloseTo((y0 + y1) / 2);
});
