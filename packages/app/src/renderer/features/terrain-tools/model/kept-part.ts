/**
 * What was kept on the map as a part of the project: its state, its entry and the short form of an answer
 * (`docs/plans/map-projects.md` sections 2 and 3).
 *
 * @remarks
 * Owns: `KEPT_PART`, and what of a kept one is asked, which is saved, beside what was answered.
 * Does not own: the shape of the entry (`@miltiadis/domain`), or when anything is written
 * (`keep-in-project.ts`).
 * Runs in: Electron renderer, without the DOM.
 */
import {
  ok,
  parseProjectTerrain,
  projectTerrainEntry,
  type Geodetic,
  type SavedKept,
} from '@miltiadis/domain';
import type { ProjectPart } from '@/entities/map-project/index.ts';
import { figuresOf } from '../lib/section.ts';
import type { AnalysisSettings } from './analysis-settings.ts';
import type { Kept } from './kept.ts';

/** The short form of an answer, with the pack and the settings that it holds for. */
export type SavedAnswer = NonNullable<SavedKept['answer']>;

/** What a planner asked and named. */
export type Asked = Pick<
  Kept,
  | 'id'
  | 'kind'
  | 'number'
  | 'label'
  | 'names'
  | 'a'
  | 'b'
  | 'observerMm'
  | 'targetMm'
  | 'radiusM'
  | 'isHidden'
> & { readonly answer: SavedAnswer | null };

export interface KeptInProject {
  readonly lastId: number;
  readonly kept: readonly Asked[];
}

const E8 = 100_000_000;
const savedPlace = ({ latDeg, lonDeg }: Geodetic): number[] => [
  Math.round(latDeg * E8),
  Math.round(lonDeg * E8),
];
const placeOf = ([latE8 = 0, lonE8 = 0]: readonly number[]): Geodetic => ({
  latDeg: latE8 / E8,
  lonDeg: lonE8 / E8,
});

export const KEPT_PART: ProjectPart<KeptInProject> = {
  path: 'terrain.json',
  empty: { lastId: 0, kept: [] },
  write: ({ lastId, kept }) =>
    lastId === 0
      ? null
      : projectTerrainEntry({
          kind: 'project-terrain',
          schemaVersion: 1,
          lastId,
          kept: kept.map(({ names, a, b, ...each }) => ({
            ...each,
            nameA: names.a,
            nameB: names.b,
            a: savedPlace(a),
            b: b && savedPlace(b),
          })),
        }),
  read(data) {
    const read = parseProjectTerrain(data);
    if (!read.ok) return read;
    const { lastId, kept } = read.value;
    return ok({
      lastId,
      kept: kept.map(({ nameA, nameB, a, b, ...each }) => ({
        ...each,
        names: { a: nameA, b: nameB },
        a: placeOf(a),
        b: b && placeOf(b),
      })),
    });
  },
  settle: (restored, { lastId }) => ({ ...restored, lastId }),
};

const QUESTION = ['kind', 'a', 'b', 'observerMm', 'targetMm', 'radiusM'] as const;

/** Whether both ask the terrain the same. */
export const isSameQuestion = (one: Omit<Asked, 'answer'>, other: Omit<Asked, 'answer'>): boolean =>
  QUESTION.every((key) => one[key] === other[key]);

/** Whether both are the same to the planner, whatever the answer. */
export const isSameAsked = (one: Omit<Asked, 'answer'>, other: Omit<Asked, 'answer'>): boolean =>
  isSameQuestion(one, other) &&
  one.label === other.label &&
  one.names.a === other.names.a &&
  one.names.b === other.names.b &&
  one.isHidden === other.isHidden;

/** What is asked and named in `one`, without any answer. */
export const questionOf = ({
  id,
  kind,
  number,
  label,
  names,
  a,
  b,
  observerMm,
  targetMm,
  radiusM,
  isHidden,
}: Omit<Asked, 'answer'>): Omit<Asked, 'answer'> => ({
  ...{ id, kind, number, label, names, a, b, observerMm, targetMm, radiusM, isHidden },
});

/** The answer of `kept` in its short form; null where there is none. */
export function answerOf(
  { kind, line, counts }: Pick<Kept, 'kind' | 'line' | 'counts'>,
  { blockMode, isCurved }: Pick<AnalysisSettings, 'blockMode' | 'isCurved'>,
  { contentHash, patches }: { readonly contentHash: string; readonly patches: readonly string[] },
): SavedAnswer | null {
  const answer: SavedAnswer = {
    ...{ pack: contentHash, patches: [...patches], blockMode, isCurved },
    ...{ sees: null, lowestMm: null, highestMm: null, seenMilli: null },
  };
  if (kind === 'view') {
    if (counts === null) return null;
    const all = counts.seen + counts.marginal + counts.hidden + counts.unknown;
    return { ...answer, seenMilli: all === 0 ? 0 : Math.round((1000 * counts.seen) / all) };
  }
  // The line of the other kind stays until the answer of this one is there.
  if (line?.kind !== kind) return null;
  if (kind === 'sight') return { ...answer, sees: line.sight?.class ?? null };
  const figures = figuresOf(line.section);
  if (figures === null) return answer;
  const { lowestMm, highestMm } = figures;
  return { ...answer, lowestMm: Math.round(lowestMm), highestMm: Math.round(highestMm) };
}

/** Whether both hold for the same heights: the same pack with the same better heights over it. */
export const isOfSamePack = (one: SavedAnswer, other: SavedAnswer): boolean =>
  one.pack === other.pack && one.patches.join() === other.patches.join();

/** Whether both say the same, reckoned in the same way. */
export const saysSame = (one: SavedAnswer, other: SavedAnswer): boolean =>
  (['blockMode', 'isCurved', 'sees', 'lowestMm', 'highestMm', 'seenMilli'] as const).every(
    (key) => one[key] === other[key],
  );
