import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { readCapture, writeCapture } from '@miltiadis/terrain/kernels';
import { sampleCaptures } from './captures.ts';
import { tripletProblems } from './triplet-check.ts';

const folder = new URL('../../../../crates/kernels-check/vectors/captures/', import.meta.url);

test(
  'the committed captures, which cargo replays, are those that the kernels write today',
  { tags: ['determinism'] },
  () => {
    const samples = sampleCaptures();
    expect(samples.size).toBe(14);
    for (const [name, bytes] of samples) {
      // Compared without compression, which may differ between versions of zlib.
      const [committed, made] = [readFileSync(new URL(name, folder)), bytes].map((file) => {
        const read = readCapture(new Uint8Array(file));
        if (!read.ok) throw new Error(`${name}: ${read.error.reason}`);
        return writeCapture(read.value);
      });
      const isSame = Buffer.compare(committed ?? bytes, made ?? bytes) === 0;
      expect(isSame, `${name}: pnpm tools kernel:captures`).toBe(true);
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
