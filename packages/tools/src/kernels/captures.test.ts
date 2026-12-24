import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { sampleCaptures } from './captures.ts';
import { tripletProblems } from './triplet-check.ts';

const folder = new URL('../../../../crates/kernels-check/vectors/captures/', import.meta.url);

test(
  'the committed captures, which cargo replays, are those that the kernels write today',
  { tags: ['determinism'] },
  () => {
    const samples = sampleCaptures();
    expect(samples.size).toBe(10);
    for (const [name, bytes] of samples) {
      const committed = readFileSync(new URL(name, folder));
      expect(Buffer.compare(committed, bytes), `${name}: pnpm tools kernel:captures`).toBe(0);
    }
  },
);

test(
  'a kernel that changes in Rust alone is named with the parts that are missing',
  { tags: ['determinism'] },
  () => {
    const rust = 'crates/tk-core/src/pyramid.rs';
    const ts = 'packages/terrain/src/kernels/ts/pyramid.ts';
    const vectors = 'crates/kernels-check/vectors/pyramid.json';
    expect(tripletProblems([rust, 'README.md'], false)).toEqual([
      `pyramid: changed without ${ts} and ${vectors}`,
    ]);
    expect(tripletProblems([rust, ts], false)).toEqual([`pyramid: changed without ${vectors}`]);
    expect(tripletProblems([rust, ts, vectors], false)).toEqual([]);
    expect(tripletProblems([vectors], false)).toEqual([]);
    expect(tripletProblems([rust], true)).toEqual([]);
  },
);
