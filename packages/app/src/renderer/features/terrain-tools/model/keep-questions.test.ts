import { expect, test } from 'vitest';
import { createStore } from 'zustand/vanilla';
import { createProjectDocument, type MapProject } from '@/entities/map-project/index.ts';
import type { Areas } from './areas.ts';
import type { DrawnLinesState } from './drawn-lines.ts';
import { keepQuestions } from './keep-questions.ts';
import { KEPT_PART, type KeptInProject } from './kept-part.ts';
import type { OverviewState } from './overview.ts';
import type { SeenFromState } from './seen-from.ts';
import type { ToolsState } from './terrain-tools.ts';

const line = { id: 7, path: 0 };
const eye = { at: { latDeg: 38, lonDeg: 24 }, keptId: null };
const along = { kind: 'along', line, isWhole: false, part: 0.25 } as const;

/** The question of several places and of a line, without anything that answers. */
function setUp() {
  const overview = createStore<Pick<OverviewState, 'open'>>()(() => ({ open: null }));
  const seen = createStore<Pick<SeenFromState, 'line' | 'eye'>>()(() => ({
    line: null,
    eye: null,
  }));
  const patch = (change: object): void => {
    const { open } = overview.getState();
    if (open?.kind === 'along') overview.setState({ open: { ...open, ...change } });
  };
  const areas = {
    overview: {
      store: overview,
      close: () => {
        overview.setState({ open: null });
      },
      openAlong: (of: typeof line) => {
        overview.setState({ open: { ...along, line: of, part: 0 } });
      },
      moveTo: (part: number) => {
        patch({ part });
      },
      setWhole: (isWhole: boolean) => {
        patch({ isWhole });
      },
    },
    seenFrom: {
      store: seen,
      close: () => {
        seen.setState({ line: null, eye: null });
      },
      openAt: (of: typeof line, from: typeof eye) => {
        seen.setState({ line: of, eye: from });
      },
    },
  };
  const drawn = createStore<Pick<DrawnLinesState, 'lines'>>()(() => ({ lines: [] }));
  const document = createProjectDocument();
  const opened = createStore<{ openings: number }>()(() => ({ openings: 0 }));
  keepQuestions(
    areas as unknown as Areas,
    { store: createStore<Pick<ToolsState, 'kept'>>()(() => ({ kept: [] })) } as never,
    { store: drawn } as never,
    { document, store: opened } as unknown as MapProject,
  );
  const draw = (...ids: number[]): void => {
    drawn.setState({
      lines: ids.map((id) => ({ id, name: '', paths: [{} as never], key: {} })),
    });
  };
  const load = (state: Partial<KeptInProject>): void => {
    document.load(new Map([[KEPT_PART.path, { ...KEPT_PART.empty, ...state }]]));
  };
  const say = (): void => {
    opened.setState({ openings: opened.getState().openings + 1 });
  };
  const asked = () => [overview.getState().open, seen.getState().line, seen.getState().eye];
  return { areas, document, draw, load, say, asked };
}

test(
  'what is asked of a drawn line is there when its project is opened again, and not in another one',
  { tags: ['hot:view'] },
  () => {
    const { areas, document, draw, load, say, asked } = setUp();
    const saved = () => document.get(KEPT_PART);

    // The lines of an opened project may come to the map after it.
    load({ overview: along, seenFrom: { line, eye } });
    say();
    expect.soft(asked()).toEqual([null, null, null]);
    draw(7, 8);
    expect.soft(asked()).toEqual([along, line, eye]);
    expect.soft(saved()).toMatchObject({ overview: along, seenFrom: { line, eye } });
    expect.soft(document.store.getState()).toMatchObject({ canUndo: false, work: 0 });

    areas.overview.moveTo(0.5);
    expect.soft(saved().overview).toMatchObject({ part: 0.5 });

    // What was open belongs to the project before, also while the lines of the next one come.
    load({ overview: { ...along, line: { id: 1, path: 0 } } });
    areas.overview.close();
    draw(1);
    expect.soft(saved().overview).toMatchObject({ line: { id: 1 } });
    say();
    expect.soft(asked()).toEqual([{ ...along, line: { id: 1, path: 0 } }, null, null]);

    // A line that is no more is not asked about.
    load({ overview: along });
    say();
    draw(2);
    expect.soft(asked()).toEqual([null, null, null]);
    expect.soft(saved().overview).toBeNull();
  },
);
