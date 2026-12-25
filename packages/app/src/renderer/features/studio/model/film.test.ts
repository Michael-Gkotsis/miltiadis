import { expect, test } from 'vitest';
import { MAX_VIDEO_PIECE_BYTES } from '@/shared/api/index.ts';
import { saveSteps } from './film.ts';

test(
  'a long piece of a video goes to the disk whole and in order, in pieces that main takes',
  { tags: ['hot:formats'] },
  async () => {
    const taken: Uint8Array[] = [];
    const ids = new Set<number>();
    const step = saveSteps({
      video: (sent) => {
        ids.add(sent.id);
        if (sent.do === 'append') taken.push(sent.bytes);
        return Promise.resolve({ ok: true, value: { done: true } });
      },
    });
    const bytes = new Uint8Array(2 * MAX_VIDEO_PIECE_BYTES + 3);
    bytes[MAX_VIDEO_PIECE_BYTES - 1] = 1;
    bytes[MAX_VIDEO_PIECE_BYTES] = 2;
    bytes[bytes.length - 1] = 3;
    await step({ do: 'append', bytes });
    expect(taken.map(({ byteLength }) => byteLength)).toEqual([
      MAX_VIDEO_PIECE_BYTES,
      MAX_VIDEO_PIECE_BYTES,
      3,
    ]);
    expect([taken[0]?.at(-1), taken[1]?.[0], taken[2]?.[2], ids.size]).toEqual([1, 2, 3, 1]);
  },
);
