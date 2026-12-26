/**
 * What was kept on the map as a part of the project: its state, its entry and the short form of an answer
 * (`docs/plans/map-projects.md` sections 2 and 3).
 *
 * @remarks
 * Owns: `KEPT_PART`, and what of a kept one is asked, which is saved, beside what was answered.
 * Does not own: the shape of the entry (`@miltiadis/domain`), or when anything is written
 * (`keep-in-project.ts`).
 * Runs in: Electron renderer, without the DOM.
 *
 * INVARIANT: whatever is kept can be saved: a figure or a name outside what the entry takes is held at its
 * end, and never refused.
 */
import {
  heldWhole,
  ok,
  parseProjectTerrain,
  placeOfSaved,
  projectTerrainEntry,
  savedPlace,
  savedText,
  type ProjectTerrain,
  type SavedKept,
} from '@miltiadis/domain';
import type { ProjectPart } from '@/entities/map-project/index.ts';
import { figuresOf } from '../lib/section.ts';
import type { AnalysisSettings } from './analysis-settings.ts';
import { cellsOf } from './answers.ts';
import type { OpenPath } from './drawn-lines.ts';
import type { Kept } from './kept.ts';
import type { Overview } from './overview.ts';
import type { SeenFromState } from './seen-from.ts';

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
  | 'groupId'
  | 'isHidden'
> & { readonly answer: SavedAnswer | null };

/** What was asked of several places together, or of a drawn line; the answers are worked out again. */
export interface OpenQuestions {
  readonly overview: Overview | null;
  readonly seenFrom: Seen | null;
}
/** A drawn line and the place that it is looked at from. */
export interface Seen {
  readonly line: OpenPath;
  readonly eye: NonNullable<SeenFromState['eye']>;
}

export interface KeptInProject extends OpenQuestions {
  readonly lastId: number;
  readonly kept: readonly Asked[];
}

const NAME_LETTERS = 400;
const MOST_HEIGHT_MM = 100_000_000;
const MOST_RANGE_M = 1_000_000;

const MILLION = 1_000_000;
function savedOverview(overview: Overview | null): ProjectTerrain['overview'] {
  if (overview === null) return null;
  if (overview.kind === 'several') return { kind: 'several', ids: [...overview.ids] };
  const { line, isWhole, part } = overview;
  return {
    kind: 'along',
    line: line.id,
    path: line.path,
    isWhole,
    partE6: heldWhole(part * MILLION, 0, MILLION),
  };
}
function overviewOf(saved: ProjectTerrain['overview']): Overview | null {
  if (saved?.kind !== 'along') return saved;
  const { line, path, isWhole, partE6 } = saved;
  return { kind: 'along', line: { id: line, path }, isWhole, part: partE6 / MILLION };
}

export const KEPT_PART: ProjectPart<KeptInProject> = {
  path: 'terrain.json',
  empty: { lastId: 0, kept: [], overview: null, seenFrom: null },
  write: ({ lastId, kept, overview, seenFrom }) =>
    lastId === 0 && overview === null && seenFrom === null
      ? null
      : projectTerrainEntry({
          kind: 'project-terrain',
          schemaVersion: 2,
          lastId,
          kept: kept.map(({ names, a, b, ...each }) => ({
            ...each,
            label: savedText(each.label, NAME_LETTERS),
            nameA: savedText(names.a, NAME_LETTERS),
            nameB: savedText(names.b, NAME_LETTERS),
            observerMm: heldWhole(each.observerMm, 0, MOST_HEIGHT_MM),
            targetMm: heldWhole(each.targetMm, 0, MOST_HEIGHT_MM),
            radiusM: heldWhole(each.radiusM, 1, MOST_RANGE_M),
            a: savedPlace(a),
            b: b && savedPlace(b),
          })),
          overview: savedOverview(overview),
          seenFrom: seenFrom && {
            line: seenFrom.line.id,
            path: seenFrom.line.path,
            place: savedPlace(seenFrom.eye.at),
            keptId: seenFrom.eye.keptId,
          },
        }),
  read(data) {
    const read = parseProjectTerrain(data);
    if (!read.ok) return read;
    const { lastId, kept, overview, seenFrom } = read.value;
    return ok({
      lastId,
      kept: kept.map(({ nameA, nameB, a, b, ...each }) => ({
        ...each,
        names: { a: nameA, b: nameB },
        a: placeOfSaved(a),
        b: b && placeOfSaved(b),
      })),
      overview: overviewOf(overview),
      seenFrom: seenFrom && {
        line: { id: seenFrom.line, path: seenFrom.path },
        eye: { at: placeOfSaved(seenFrom.place), keptId: seenFrom.keptId },
      },
    });
  },
  // What is being looked at is no work, so an undo leaves it as it is.
  settle: (restored, { lastId, overview, seenFrom }) => ({
    ...restored,
    lastId,
    overview,
    seenFrom,
  }),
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
  one.groupId === other.groupId &&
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
  groupId,
  isHidden,
}: Omit<Asked, 'answer'>): Omit<Asked, 'answer'> => ({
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
  groupId,
  isHidden,
});

/** The answer of `kept` in its short form; null where there is none. */
export function answerOf(
  { kind, line, counts }: Pick<Kept, 'kind' | 'line' | 'counts'>,
  { blockMode, isCurved }: Pick<AnalysisSettings, 'blockMode' | 'isCurved'>,
  { contentHash, patches }: { readonly contentHash: string; readonly patches: readonly string[] },
): SavedAnswer | null {
  const answer: SavedAnswer = {
    pack: contentHash,
    patches: [...patches],
    blockMode,
    isCurved,
    sees: null,
    lowestMm: null,
    highestMm: null,
    seenMilli: null,
  };
  if (kind === 'view') {
    if (counts === null) return null;
    const all = cellsOf(counts);
    return { ...answer, seenMilli: all === 0 ? 0 : Math.round((1000 * counts.seen) / all) };
  }
  // The line of the other kind stays until the answer of this one is there.
  if (line?.kind !== kind) return null;
  if (kind === 'sight') {
    const sees = line.sight?.class ?? null;
    // The file knows no finer class; it is worked out again when the project opens.
    return { ...answer, sees: sees === 'probably-hidden' ? 'hidden' : sees };
  }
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
