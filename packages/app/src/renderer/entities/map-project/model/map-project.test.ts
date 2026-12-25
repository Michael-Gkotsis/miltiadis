import { DataError, err, ok, type ProjectEntry } from '@miltiadis/domain';
import { seededInts } from '@miltiadis/domain/testing';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { ProjectChange, Projects } from '@/shared/api/index.ts';
import { createProjectDocument, type ProjectPart } from './document.ts';
import { GROUPS_PART } from './groups.ts';
import { createMapProject, TITLE } from './map-project.ts';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A list of numbers with a counter that never goes back, and a view that is no work. */
interface Notes {
  readonly lastId: number;
  readonly ids: readonly number[];
  readonly view: number;
}

const partAt = (path: string): ProjectPart<Notes> => ({
  path,
  empty: { lastId: 0, ids: [], view: 0 },
  write: (state) =>
    state.lastId === 0 && state.view === 0
      ? null
      : {
          path,
          class: 'map',
          items: state.ids.length,
          data: savedAs(state),
        },
  read: (data) => ok(JSON.parse(new TextDecoder().decode(data)) as Notes),
  settle: (restored, { lastId, view }) => ({ ...restored, lastId, view }),
});
const savedAs = (value: object) => new TextEncoder().encode(JSON.stringify(value));
const A = partAt('a.json');
const B = partAt('b.json');

const add = (state: Notes): Notes => ({
  ...state,
  lastId: state.lastId + 1,
  ids: [...state.ids, state.lastId + 1],
});

test(
  'undoing every step gives the first state back and redoing them the last, but ids and the view stay',
  { tags: ['hot:formats'] },
  () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const random = seededInts(seed);
      const document = createProjectDocument();
      const ids = (): string => JSON.stringify([document.get(A).ids, document.get(B).ids]);
      /** The content after each step, with the empty one first. */
      const after = [ids()];
      for (let i = 0; i < 60; i += 1) {
        const part = random.below(2) === 0 ? A : B;
        const what = random.below(6);
        if (what === 0) document.note(part, (state) => ({ ...state, view: state.view + 1 }));
        else if (what === 1) document.change(part, (state) => state);
        else if (what === 2) {
          document.inOneStep(() => {
            document.change(A, add);
            document.change(B, add);
            document.change(A, add);
          });
          after.push(ids());
        } else if (what === 3) {
          const gesture = `drag-${String(i)}`;
          for (let k = 0; k < 3; k += 1) document.change(part, add, gesture);
          after.push(ids());
        } else if (what === 4 && after.length > 1) {
          document.undo();
          after.pop();
          expect(ids()).toBe(after.at(-1));
        } else {
          document.change(part, add);
          after.push(ids());
        }
      }
      const last = document.get(A);
      for (const expected of after.toReversed().slice(1)) {
        document.undo();
        expect(ids(), `seed ${String(seed)}`).toBe(expected);
      }
      expect(document.store.getState().canUndo).toBe(false);
      expect(document.get(A)).toEqual({ ...last, ids: [] });
      for (const expected of after.slice(1)) {
        document.redo();
        expect(ids(), `seed ${String(seed)}`).toBe(expected);
      }
      expect(document.get(A)).toEqual(last);
    }
  },
);

const UID = 'a'.repeat(32);

/** A main process that has one other project and takes what it is sent, until it is told to fail. */
function main() {
  const sent: string[] = [];
  const state = { isFull: false, delayMs: 0 };
  const line = (kind: string, { entries, removed = [], isWork }: Partial<ProjectChange>): string =>
    [
      kind,
      ...(entries ?? []).map(({ path }) => path),
      ...removed.map((path) => `-${path}`),
      ...(isWork === false ? ['view'] : []),
    ].join(' ');
  const take = async <T>(text: string, value: T) => {
    sent.push(text);
    if (state.delayMs > 0) await new Promise((done) => setTimeout(done, state.delayMs));
    return state.isFull
      ? ({ ok: false, error: { code: 'project.no-space', message: '' } } as const)
      : ok(value);
  };
  const entry = A.write({ lastId: 7, ids: [7], view: 1 }) as ProjectEntry & {
    data: Uint8Array<ArrayBuffer>;
  };
  // As an application without groups saved them: a drawing has the name of its group.
  const older = {
    schemaVersion: 1,
    drawings: [{ id: 1, group: 'North' }],
    lastId: 1,
    ids: [1],
    view: 0,
  };
  const drawings = { ...entry, path: 'drawings.json', data: savedAs(older) };
  const projects: Partial<Projects> = {
    create: (project) => take(line('create', project), { uid: UID }),
    autosave: (change) => take(line('save', change), { savedAtMs: 1 }),
    open: () =>
      take('open', {
        uid: 'b'.repeat(32),
        head: { name: 'Other', marking: '', pack: null },
        entries: [entry, drawings, { ...entry, path: 'later.json' }],
        savedAtMs: 5,
        isOlder: false,
        hasReplaced: false,
        file: null,
      }),
  };
  return { projects: projects as Projects, sent, state };
}

test(
  'a change is sent within a second, with what changed and no more, and again when it was not saved',
  { tags: ['format'] },
  async () => {
    const { projects, sent, state } = main();
    const project = createMapProject(projects, [A, B]);
    const { document } = project;
    document.note(A, (now) => ({ ...now, view: 1 }));
    await vi.advanceTimersByTimeAsync(2000);
    expect(sent, 'looking makes no project').toEqual([]);

    for (let i = 0; i < 9; i += 1) {
      document.change(B, add);
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(sent).toEqual(['create a.json b.json']);
    await vi.advanceTimersByTimeAsync(1000);
    expect(project.isWorkBehind()).toBe(false);
    expect(sent.splice(0)).toEqual(['create a.json b.json', 'save b.json']);

    document.note(A, (now) => ({ ...now, view: 0 }));
    await vi.advanceTimersByTimeAsync(1000);
    document.change(TITLE, (title) => ({ ...title, name: 'Ridge' }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(sent.splice(0)).toEqual(['save -a.json view', 'save']);

    state.isFull = true;
    document.change(A, add);
    await vi.advanceTimersByTimeAsync(1000);
    expect(project.store.getState().save).toEqual({ kind: 'failed', code: 'project.no-space' });
    expect((await project.open(UID)).ok, 'work that is not saved is not left').toBe(false);
    expect(document.get(A).ids).toEqual([1]);
    state.isFull = false;
    await vi.advanceTimersByTimeAsync(6000);
    expect(project.store.getState().save.kind).toBe('saved');
    expect(sent.every((text) => text === 'save a.json')).toBe(true);
    project.destroy();
  },
);

test(
  'a part that throws or writes what it cannot read holds back that save only, and work outlives an opening',
  { tags: ['format'] },
  async () => {
    const { projects, sent, state } = main();
    const fault = { kind: '' };
    const project = createMapProject(projects, [
      {
        ...A,
        write: (notes) => {
          if (fault.kind === 'throws') throw new Error('no whole number');
          return A.write(notes);
        },
        read: (data) => (fault.kind === 'unreadable' ? err(new DataError('x.y')) : A.read(data)),
      },
    ]);
    const { document } = project;
    for (const kind of ['throws', 'unreadable']) {
      fault.kind = kind;
      document.change(A, add);
      expect((await project.flush()).ok, kind).toBe(false);
      expect(project.store.getState().save).toEqual({ kind: 'failed', code: 'project.invalid' });
      expect(sent.splice(0)).toEqual([]);
      fault.kind = '';
      await vi.advanceTimersByTimeAsync(6000);
      expect(project.store.getState().save.kind, kind).toBe('saved');
      expect(sent.splice(0), kind).toHaveLength(1);
    }

    state.delayMs = 50;
    const opening = project.open('b'.repeat(32));
    await vi.advanceTimersByTimeAsync(25);
    document.change(A, add);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await opening).toMatchObject({ ok: false, error: { code: 'user.cancelled' } });
    expect(document.get(A).ids).toEqual([1, 2, 3]);
    // The project of that work is opened again before it is saved.
    expect(sent).toEqual(['open', 'open', 'save a.json']);
    project.destroy();
  },
);

test(
  'another project opens after the last change of the present one, with nothing of it left and its groups saved',
  { tags: ['format'] },
  async () => {
    const { projects, sent, state } = main();
    const project = createMapProject(projects, [A, B, partAt('drawings.json'), GROUPS_PART]);
    const { document } = project;
    state.delayMs = 50;
    document.change(B, add);
    const opening = project.open(UID);
    await vi.advanceTimersByTimeAsync(25);
    document.change(B, add);
    await vi.advanceTimersByTimeAsync(3000);
    expect((await opening).ok).toBe(true);
    expect(sent).toEqual(['create b.json', 'save b.json', 'open']);
    expect(document.get(A).ids).toEqual([7]);
    expect(document.get(B)).toBe(B.empty);
    expect(document.get(TITLE).name).toBe('Other');
    expect(document.store.getState().canUndo).toBe(false);
    expect(project.isWorkBehind()).toBe(false);

    // Groups that the older project only names go with its first save, and the drawings that are in them.
    expect(document.get(GROUPS_PART).groups).toMatchObject([{ id: 1, name: 'North' }]);
    document.change(A, add);
    await vi.advanceTimersByTimeAsync(2000);
    expect(sent.at(-1)).toBe('save a.json drawings.json groups.json');
    project.destroy();
  },
);
