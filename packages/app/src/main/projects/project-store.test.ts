import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ProjectEntry } from '@miltiadis/domain';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { diskSteps, type DiskSteps } from './disk-steps.ts';
import { versionsToDrop } from './kept-versions.ts';
import { createProjectStore, type ProjectChange, type ProjectStore } from './project-store.ts';

let base: string;
beforeAll(() => {
  base = mkdtempSync(join(tmpdir(), 'miltiadis-projects-'));
});
afterAll(() => {
  rmSync(base, { recursive: true, force: true });
});

const MINUTE = 60_000;
const UID = '0123456789abcdef0123456789abcdef';
const head = { name: 'Example', marking: '', pack: null };

const entry = (text: string, path = 'later.txt'): ProjectEntry => ({
  path,
  class: 'map',
  items: null,
  data: Buffer.from(text),
});
const change = (text: string, isWork = true): ProjectChange => ({
  head,
  entries: [entry(text)],
  removed: [],
  isWork,
});

/** The steps without the flushes, which cost most of the time of a save and change no content. */
const quickSteps: DiskSteps = { ...diskSteps, write: (path, data) => writeFile(path, data) };

/** A store in a folder of its own, with a clock that the test sets. */
function storeIn(name: string, steps = quickSteps) {
  const root = join(base, name);
  const clock = { ms: 1_800_000_000_000 };
  const store = createProjectStore({ root, now: () => clock.ms, newUid: () => UID, steps });
  const file = (path: string): string => join(root, UID, path);
  return { root, clock, store, file };
}

/** What a new start finds: the text of the entry, `older` with it when that was said, or the refusal. */
async function found(name: string): Promise<string> {
  const opened = await storeIn(name).store.open(UID);
  if (!opened.ok) return opened.error.code;
  const text = Buffer.from(opened.value.project.entries[0]?.data ?? []).toString();
  return opened.value.isOlder ? `older ${text}` : text;
}

/** Steps that end the process, so to say, at the step number `at`; a write is then half done. */
function cutAt(at: number): { steps: DiskSteps; count: () => number } {
  let n = 0;
  const isCut = (): boolean => (n += 1) >= at;
  const steps: DiskSteps = {
    write: async (path, data) => {
      if (n >= at) throw new Error('cut');
      const isLast = isCut();
      await writeFile(path, isLast ? data.subarray(0, data.length / 2) : data);
      if (isLast) throw new Error('cut');
    },
    rename: async (from, to) => {
      if (isCut()) throw new Error('cut');
      await quickSteps.rename(from, to);
    },
  };
  return { steps, count: () => n };
}

test(
  'a save that is cut short at any step leaves the state before it or after it',
  { tags: ['format'] },
  async () => {
    const outcomes: string[] = [];
    for (let at = 1; ; at += 1) {
      const name = `cut-${String(at)}`;
      const first = storeIn(name).store;
      await first.create(head, [entry('one')]);
      await first.save(UID, change('two'));
      const { steps, count } = cutAt(at);
      const { store } = storeIn(name, steps);
      await store.open(UID);
      const isSaved = await store.save(UID, change('three')).then(
        () => true,
        () => false,
      );
      outcomes.push(await found(name));
      // The next start goes on from there as if nothing had been.
      const next = storeIn(name).store;
      await next.open(UID);
      await next.save(UID, change('four'));
      await next.close();
      expect(await found(name)).toBe('four');
      if (isSaved) {
        expect(count()).toBe(at - 1);
        break;
      }
    }
    // Entry, manifest and state are each written and renamed, and the state before moves aside.
    expect(outcomes).toEqual([...Array<string>(6).fill('two'), 'three', 'three']);
  },
);

test(
  'a damaged state gives the one before it and says so; one of a newer version is left alone',
  { tags: ['format'] },
  async () => {
    const { store, file } = storeIn('damaged');
    await store.create(head, [entry('one')]);
    await store.save(UID, change('two'));
    writeFileSync(file('head.json'), '{"kind":');
    expect((await store.list())[0]?.manifest).toBeNull();
    expect(await found('damaged')).toBe('older one');

    const again = storeIn('damaged').store;
    await again.open(UID);
    await again.save(UID, change('three'));
    await again.save(UID, change('four'));
    const objects = readdirSync(file('objects')).map((name) => file(`objects/${name}`));
    const four = objects.find((path) => readFileSync(path, 'utf8') === 'four') ?? '';
    writeFileSync(four, 'FOUR');
    expect(await found('damaged')).toBe('older three');

    const newer = '{"kind":"project-state","schemaVersion":2}';
    writeFileSync(file('head.json'), newer);
    expect(await found('damaged')).toBe('project.newer-schema');
    expect(readFileSync(file('head.json'), 'utf8')).toBe(newer);
    await expect(again.open('../damaged')).rejects.toThrow('project-store.bad-uid');
  },
);

test(
  'a change for another project is not written, and damaged or missing versions stop nothing',
  { tags: ['format'] },
  async () => {
    const { store, file } = storeIn('rough');
    await store.create(head, [entry('one')]);
    expect(await store.save('f'.repeat(32), change('of another'))).toBe(false);
    await store.keepVersion('First');
    await store.save(UID, change('two'));
    await store.save(UID, change('three'));
    await store.save(UID, change('four'));
    writeFileSync(file('versions/1.json'), '{"kind":');
    await store.close();
    const texts = readdirSync(file('objects')).map((name) =>
      readFileSync(file(`objects/${name}`), 'utf8'),
    );
    expect(texts.filter((text) => !text.startsWith('{')).sort()).toEqual(['four', 'three']);

    rmSync(file('versions'), { recursive: true });
    const again = storeIn('rough').store;
    expect((await again.list()).map(({ versions }) => versions)).toEqual([0]);
    await again.open(UID);
    await again.keepVersion('Second');
    expect(await again.versions()).toHaveLength(1);
  },
);

test(
  'versions come with a name, after 30 minutes of work and on closing, and any of them comes back',
  { tags: ['format'] },
  async () => {
    const { store, clock, file } = storeIn('versions');
    const names = async (of: ProjectStore): Promise<string[]> =>
      (await of.versions()).map(({ n, name }) => `${String(n)} ${name ?? 'automatic'}`);
    await store.create(head, [entry('one'), entry('kept', 'other.txt')]);
    await store.keepVersion('First idea');
    await store.save(UID, change('two'));
    clock.ms += 31 * MINUTE;
    await store.save(UID, change('three'));
    clock.ms += 31 * MINUTE;
    await store.save(UID, change('three', false));
    expect(await names(store)).toEqual(['2 automatic', '1 First idea']);

    await store.save(UID, { ...change('four'), removed: ['other.txt'] });
    const back = await store.goBack(1);
    expect(back.ok && back.value.entries.map(({ data }) => Buffer.from(data).toString())).toEqual([
      'one',
      'kept',
    ]);
    // An hour of work was kept when "four" was saved, so going back found it as a version already.
    expect(await names(store)).toEqual(['3 automatic', '2 automatic', '1 First idea']);
    await store.renameVersion(3, 'Second idea');
    await store.deleteVersion(2);
    await store.close();
    expect(await found('versions')).toBe('one');
    const texts = readdirSync(file('objects')).map((name) =>
      readFileSync(file(`objects/${name}`), 'utf8'),
    );
    expect(texts.filter((text) => !text.startsWith('{')).sort()).toEqual(['four', 'kept', 'one']);

    const next = storeIn('versions').store;
    await next.open(UID);
    expect(await names(next)).toEqual(['4 automatic', '3 Second idea', '1 First idea']);
    await next.save(UID, change('one', false));
    await next.close();
    await next.open(UID);
    expect(await names(next)).toHaveLength(3);
  },
);

test(
  'the last 50 automatic versions stay, the last of each of 60 days, and every named one',
  { tags: ['format'] },
  () => {
    const DAY = 1440 * MINUTE;
    const nowMs = 20_000 * DAY;
    // Four a day for 100 days; number 1 is the oldest, and every hundredth has a name.
    const versions = Array.from({ length: 400 }, (_, i) => ({
      n: i + 1,
      savedAtMs: nowMs - (400 - i) * (DAY / 4),
      name: i % 100 === 0 ? 'kept' : null,
    }));
    const gone = new Set(versionsToDrop(versions, nowMs));
    const stay = versions.filter(({ n }) => !gone.has(n)).map(({ n }) => n);
    expect(stay.slice(-50)).toEqual(Array.from({ length: 50 }, (_, i) => 351 + i));
    expect(stay.slice(0, 3)).toEqual([1, 101, 160 + 4]);
    expect(stay.slice(3, 6)).toEqual([168, 172, 176]);
  },
);
