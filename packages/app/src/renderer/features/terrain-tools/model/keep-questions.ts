/**
 * Keeps what is asked of several places together, and of a drawn line, in the project
 * (`docs/plans/map-projects.md` section 2; M2 plan, T64).
 *
 * @remarks
 * Owns: noting the open question, and asking it again when a project is opened.
 * Does not own: the questions (`overview.ts`, `seen-from.ts`), what is kept (`keep-in-project.ts`), or the
 * form in which it is saved (`kept-part.ts`).
 * Runs in: Electron renderer.
 *
 * A question is no step of the undo. One about a view or a line that is no more is not asked again.
 */
import type { MapProject } from '@/entities/map-project/index.ts';
import type { Areas } from './areas.ts';
import type { DrawnLines, OpenPath } from './drawn-lines.ts';
import { isOffMap } from './kept.ts';
import { KEPT_PART, type OpenQuestions } from './kept-part.ts';
import type { TerrainTools } from './terrain-tools.ts';

const NONE: OpenQuestions = { overview: null, seenFrom: null };

const areSame = (one: OpenQuestions, other: OpenQuestions): boolean =>
  one.overview === other.overview &&
  one.seenFrom?.line === other.seenFrom?.line &&
  one.seenFrom?.eye === other.seenFrom?.eye;

/** Keeps the questions of `areas` from now on; call it after `keepInProject`, whose kept ones it needs. */
export function keepQuestions(
  { overview, seenFrom }: Areas,
  tools: Pick<TerrainTools, 'store'>,
  drawn: Pick<DrawnLines, 'store'>,
  { document, store: opened }: Pick<MapProject, 'document' | 'store'>,
): void {
  /** What an opened project asks of lines that are not on the map yet. */
  let waiting = NONE;
  /** What the project held when it was last read or written here. */
  let known: OpenQuestions = NONE;
  let isOpening = false;

  const note = (): void => {
    // While another project comes in, what is on the map still belongs to the one before.
    if (isOpening || !areSame(document.get(KEPT_PART), known)) return;
    const { open } = overview.store.getState();
    const { line, eye } = seenFrom.store.getState();
    const now: OpenQuestions = {
      overview: open ?? waiting.overview,
      seenFrom: line === null || eye === null ? waiting.seenFrom : { line, eye },
    };
    if (areSame(now, known)) return;
    known = now;
    document.note(KEPT_PART, (state) => ({ ...state, ...now }));
  };

  const isThere = ({ id, path }: OpenPath): boolean =>
    path < (drawn.store.getState().lines.find((line) => line.id === id)?.paths.length ?? 0);
  /** Asks what is saved of drawn lines, and gives back what cannot be asked. */
  const askOfLines = ({ overview: over, seenFrom: seen }: OpenQuestions): OpenQuestions => {
    const isAlong = over?.kind === 'along' && isThere(over.line);
    const isSeen = seen !== null && isThere(seen.line);
    if (isAlong) {
      overview.openAlong(over.line);
      overview.moveTo(over.part);
      if (over.isWhole) overview.setWhole(true);
    }
    if (isSeen) seenFrom.openAt(seen.line, seen.eye);
    return { overview: isAlong ? null : over, seenFrom: isSeen ? null : seen };
  };

  const open = (): void => {
    isOpening = true;
    known = document.get(KEPT_PART);
    overview.close();
    seenFrom.close();
    const { overview: over } = known;
    if (over?.kind === 'several') {
      const { kept } = tools.store.getState();
      const views = kept.filter((one) => one.kind === 'view' && !isOffMap(one));
      const ids = views.map(({ id }) => id).filter((id) => over.ids.includes(id));
      if (ids.length > 0) overview.openSeveral(ids);
    }
    waiting = askOfLines({ ...known, overview: over?.kind === 'along' ? over : null });
    isOpening = false;
    note();
  };

  drawn.store.subscribe(({ lines }, before) => {
    if (lines === before.lines || areSame(waiting, NONE)) return;
    isOpening = true;
    askOfLines(waiting);
    waiting = NONE;
    isOpening = false;
    note();
  });
  overview.store.subscribe(note);
  seenFrom.store.subscribe(note);

  let { openings } = opened.getState();
  opened.subscribe((state) => {
    if (state.openings === openings) return;
    ({ openings } = state);
    open();
  });
  open();
}
