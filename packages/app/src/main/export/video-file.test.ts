import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { createVideoSaver } from './video-file.ts';

const folder = mkdtempSync(join(tmpdir(), 'video-'));
afterAll(() => {
  rmSync(folder, { recursive: true });
});
const HEAD = Uint8Array.of(0x1a, 0x45, 0xdf, 0xa3, 0, 0);

test(
  'a video has its name only when it is finished, and is written nowhere but where the person says',
  { tags: ['security'] },
  async () => {
    const asked: string[] = [];
    let target: string | null = join(folder, 'way.webm');
    const saver = createVideoSaver({
      chooseTarget: (name) => {
        asked.push(name);
        return Promise.resolve(target);
      },
    });
    await expect(saver.take({ do: 'append', id: 1, bytes: HEAD })).rejects.toThrow('no video');
    await expect(saver.take({ do: 'begin', id: 1, kind: 'webm', name: '../way' })).resolves.toBe(
      true,
    );
    // Sent together: they are written in the order of the calls.
    await Promise.all([
      saver.take({ do: 'append', id: 1, bytes: HEAD }),
      saver.take({ do: 'append', id: 1, bytes: Uint8Array.of(7, 8) }),
      saver.take({ do: 'patch', id: 1, offset: 4, bytes: Uint8Array.of(9, 9) }),
    ]);
    expect(readdirSync(folder)).toEqual(['way.webm.part']);
    await expect(saver.take({ do: 'finish', id: 1 })).resolves.toBe(true);
    expect(readdirSync(folder)).toEqual(['way.webm']);
    expect([...readFileSync(join(folder, 'way.webm'))]).toEqual([
      0x1a, 0x45, 0xdf, 0xa3, 9, 9, 7, 8,
    ]);

    target = null;
    await expect(saver.take({ do: 'begin', id: 1, kind: 'mp4', name: 'B' })).resolves.toBe(false);
    expect(asked).toEqual(['way.webm', 'B.mp4']);
  },
);

test(
  'a stop, a wrong step or the end of the application leaves no unfinished video and keeps the old file',
  { tags: ['security'] },
  async () => {
    const saver = createVideoSaver({
      chooseTarget: () => Promise.resolve(join(folder, 'way.webm')),
    });
    const before = readFileSync(join(folder, 'way.webm'));
    const begin = () => saver.take({ do: 'begin', id: 1, kind: 'webm', name: 'way' });
    const left = () => {
      expect(readdirSync(folder)).toEqual(['way.webm']);
      expect(readFileSync(join(folder, 'way.webm'))).toEqual(before);
    };
    await begin();
    await saver.take({ do: 'append', id: 1, bytes: HEAD });
    await saver.take({ do: 'abort', id: 1 });
    left();
    await begin();
    await expect(
      saver.take({ do: 'append', id: 1, bytes: Uint8Array.of(0x4d, 0x5a) }),
    ).rejects.toThrow('not a video');
    left();
    await begin();
    await saver.take({ do: 'append', id: 1, bytes: HEAD });
    await expect(
      saver.take({ do: 'patch', id: 1, offset: 5, bytes: Uint8Array.of(1, 1) }),
    ).rejects.toThrow('past the end');
    left();
    await begin();
    await expect(saver.take({ do: 'finish', id: 1 })).rejects.toThrow('nothing');
    left();
    await begin();
    saver.dropNow();
    left();
    // What comes late of a file that was stopped does nothing to the next, nor does that to a file of
    // somebody else.
    const other = join(folder, 'way.webm.part');
    writeFileSync(other, 'kept');
    await begin();
    await saver.take({ do: 'begin', id: 2, kind: 'webm', name: 'way' });
    await saver.take({ do: 'abort', id: 1 });
    await expect(saver.take({ do: 'append', id: 1, bytes: HEAD })).rejects.toThrow('no video');
    await saver.take({ do: 'append', id: 2, bytes: HEAD });
    await saver.take({ do: 'finish', id: 2 });
    expect(readFileSync(join(folder, 'way.webm'))).toEqual(Buffer.from(HEAD));
    expect(readFileSync(other, 'utf8')).toBe('kept');
    expect(readdirSync(folder)).toHaveLength(2);
  },
);
