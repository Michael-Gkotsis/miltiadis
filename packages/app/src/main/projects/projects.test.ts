import { mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { canonicalJson, writeProject, type ProjectEntry } from '@miltiadis/domain';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { zipOf } from '../packs/zip.testing.ts';
import { readProjectFile } from './project-file.ts';
import { createProjects } from './projects.ts';

let base: string;
beforeAll(() => {
  base = mkdtempSync(join(tmpdir(), 'miltiadis-project-files-'));
});
afterAll(() => {
  rmSync(base, { recursive: true, force: true });
});

const head = { name: 'North: ridge', marking: 'EXERCISE', pack: null };
const entry = (text: string): ProjectEntry => ({
  path: 'later.txt',
  class: 'map',
  items: 1,
  data: new Uint8Array(Buffer.from(text)),
});
const change = (text: string) => ({ head, entries: [entry(text)], removed: [], isWork: true });
const asBefore = { isElsewhere: false, mayReplace: false };

/** The projects of one computer, with the answers of the person who works on it. */
function computer(name: string) {
  const root = join(base, name);
  const answers = { file: null as string | null, offered: '' };
  const bin: string[] = [];
  let made = 0;
  const projects = createProjects({
    root,
    now: () => 1_800_000_000_000,
    newUid: () => String((made += 1)).padStart(32, name),
    appVersion: '0.0.0',
    chooseTarget: (offered) => {
      answers.offered = offered;
      return Promise.resolve(answers.file);
    },
    chooseFile: () => Promise.resolve(answers.file),
    trash: (path) => {
      bin.push(basename(path));
      renameSync(path, join(base, `trashed-${basename(path)}`));
      return Promise.resolve();
    },
  });
  /** Opens the file and gives its text and whether another state was there. */
  const openFile = async (): Promise<string> => {
    const read = await projects.openFile();
    if (!read?.ok) return read?.error.code ?? 'cancelled';
    const { project, hasReplaced } = read.value;
    const text = Buffer.from(project.entries[0]?.data ?? []).toString();
    return hasReplaced ? `${text}, replaced` : text;
  };
  return { root, answers, bin, projects, openFile };
}

test(
  'a project goes to another computer and back as a file, and no state of it is lost',
  { tags: ['format'] },
  async () => {
    const file = join(base, 'ridge.miltiadis');
    const a = computer('a');
    const b = computer('b');
    const uid = await a.projects.create(head, [entry('one')]);
    expect(await a.projects.saveFile(asBefore)).toEqual({ outcome: 'cancelled', file: null });
    expect(a.answers.offered).toBe('North ridge.miltiadis');
    a.answers.file = file;
    const facts = { name: 'ridge.miltiadis', isCurrent: true, isForeign: false };
    expect(await a.projects.saveFile(asBefore)).toEqual({ outcome: 'saved', file: facts });
    await a.projects.save(uid, change('two, only here'));

    b.answers.file = file;
    expect(await b.openFile()).toBe('one');
    await b.projects.save(uid, change('three'));
    // Leaving a project writes its file.
    await b.projects.close();
    const written = await readProjectFile(file);
    expect(written.ok && written.value.head).toMatchObject(head);

    // The file is not the one that this computer wrote, so nothing replaces it unasked.
    const before = readFileSync(file);
    expect((await a.projects.saveFile(asBefore)).outcome).toBe('foreign');
    await a.projects.close();
    expect(readFileSync(file)).toEqual(before);
    expect(await a.openFile()).toBe('three, replaced');
    const versions = await a.projects.versions();
    const kept = versions.map(({ entries }) => entries?.[0]?.bytes);
    expect(kept).toContain('two, only here'.length);
    expect(await a.openFile()).toBe('three');

    writeFileSync(file, 'somebody else');
    await a.projects.save(uid, change('four'));
    expect((await a.projects.saveFile({ ...asBefore, mayReplace: true })).outcome).toBe('saved');
    rmSync(file);
    await a.projects.save(uid, change('five'));
    expect((await a.projects.saveFile(asBefore)).outcome).toBe('saved');
    expect(readdirSync(base).filter((name) => name.endsWith('.tmp'))).toEqual([]);
  },
);

test('a deleted project is a project file in the recycle bin', { tags: ['format'] }, async () => {
  const { projects, root, bin } = computer('c');
  const uid = await projects.create(head, [entry('one')]);
  const other = await projects.create({ ...head, name: '' }, []);
  await projects.remove(uid);
  expect(bin).toEqual(['North ridge.miltiadis']);
  expect((await readProjectFile(join(base, 'trashed-North ridge.miltiadis'))).ok).toBe(true);
  expect((await projects.list()).map((row) => row.uid)).toEqual([other]);

  // One that cannot be read goes as it is.
  writeFileSync(join(root, other, 'head.json'), 'damaged');
  await projects.remove(other);
  expect(bin[1]).toBe(other);
  expect(await projects.list()).toEqual([]);
});

test(
  'a file that is no project is refused and changes nothing',
  { tags: ['security'] },
  async () => {
    const { projects, answers, openFile } = computer('d');
    const uid = 'd'.repeat(32);
    const files = [...writeProject({ ...head, uid }, [entry('one')])];
    const parts = files.map(([name, data]) => ({ name, data }));
    const cases = [
      ['a zip that leads elsewhere', [...parts, { name: '../head.json', data: canonicalJson({}) }]],
      ['a file nobody lists', [...parts, { name: 'extra.txt', data: canonicalJson({}) }]],
      ['an entry that states less than it has', parts.map((part) => ({ ...part, bytes: 1 }))],
      ['nothing', []],
    ] as const;
    for (const [i, [name, content]] of cases.entries()) {
      answers.file = zipOf(join(base, `hostile-${String(i)}.miltiadis`), content);
      expect(await openFile(), name).toBe('project.invalid');
    }
    writeFileSync(answers.file ?? '', 'no zip');
    expect(await openFile()).toBe('project.invalid');
    expect(await projects.list()).toEqual([]);
    answers.file = zipOf(join(base, 'good.miltiadis'), parts);
    expect(await openFile()).toBe('one');
  },
);
