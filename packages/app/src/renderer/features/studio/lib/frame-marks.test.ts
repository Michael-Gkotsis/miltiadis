/** What stands on a picture beside the map (M02-T104). */
import { expect, test } from 'vitest';
import { frameMarks, type Frame, type Mark } from './frame-marks.ts';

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
      { ...FRAME, widthPx, heightPx, title: 'T'.repeat(300), marking: 'M'.repeat(300) },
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
