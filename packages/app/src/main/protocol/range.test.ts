import { seededInts } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import { parseRange, type RangeAnswer } from './range.ts';

test(
  'a Range header on a 10-byte file is answered as RFC 9110 section 14.1.2 says: one range partial, an open or oversize end clamped, a start past the end unsatisfiable, several ranges or bad syntax the whole file',
  { tags: ['format'] },
  () => {
    const partial = (start: number, end: number): RangeAnswer => ({ kind: 'partial', start, end });
    const cases: readonly [header: string | null, expected: RangeAnswer][] = [
      [null, { kind: 'full' }],
      ['bytes=0-0', partial(0, 0)], // Content-Range: bytes 0-0/10, length 1
      ['bytes=5-', partial(5, 9)],
      ['bytes=-3', partial(7, 9)],
      ['bytes=-99', partial(0, 9)], // a suffix longer than the file is the whole file
      ['bytes=0-99', partial(0, 9)],
      ['bytes=9-9', partial(9, 9)],
      ['bytes=10-', { kind: 'unsatisfiable' }], // Content-Range: bytes */10
      ['bytes=10-12', { kind: 'unsatisfiable' }],
      ['bytes=-0', { kind: 'unsatisfiable' }],
      ['bytes=0-1,4-5', { kind: 'full' }], // several ranges: ignored, which the RFC permits
      ['bytes=5-2', { kind: 'full' }], // last before first is invalid syntax: ignored
      ['bytes= 0-1', { kind: 'full' }],
      ['items=0-1', { kind: 'full' }],
      ['bytes=', { kind: 'full' }],
      ['bytes=0-1234567890123456789', { kind: 'full' }], // beyond 15 digits: ignored
    ];
    for (const [header, expected] of cases) {
      expect.soft(parseRange(header, 10), `Range: ${header ?? '(none)'}`).toEqual(expected);
    }
    expect.soft(parseRange('bytes=0-', 0), 'an empty file has no satisfiable range').toEqual({
      kind: 'unsatisfiable',
    });
  },
);

test(
  'for random sizes and ranges a satisfiable answer has the length min(b, size - 1) - a + 1 and stays inside the file',
  { tags: ['format'] },
  () => {
    const random = seededInts(0x52414e47);
    for (let run = 0; run < 100; run += 1) {
      const size = 1 + random.below(1_000_000);
      const a = random.below(size);
      const b = a + random.below(2 * size);
      const answer = parseRange(`bytes=${String(a)}-${String(b)}`, size);
      if (answer.kind !== 'partial')
        throw new Error(
          `run ${String(run)}: ${String(a)}-${String(b)} of ${String(size)} was ${answer.kind}`,
        );
      expect.soft(answer.start, `run ${String(run)}`).toBe(a);
      expect
        .soft(answer.end - answer.start + 1, `run ${String(run)}`)
        .toBe(Math.min(b, size - 1) - a + 1);
      expect.soft(answer.end, `run ${String(run)}`).toBeLessThan(size);
    }
  },
);
