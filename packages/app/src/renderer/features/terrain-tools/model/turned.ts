/**
 * What is kept as the steps of a video change it: a line that turns to another target, a view for a target of
 * another height, and how strongly each is drawn (M2 plan 1.11, T105).
 *
 * @remarks
 * Owns: `changedAt`: what the changes have made of one at a moment; `turnedOf`: the answers for the places
 * that a line passes on its way, each worked out for its own place.
 * Does not own: the answers of the kept ones as they are (`kept.ts`), the question (`answers.ts`), or drawing
 * them (`things-on-map.ts`).
 * Runs in: Electron renderer, without the DOM.
 *
 * INVARIANT: a line is drawn with the answer of the place that it points at, or without any: while it turns in
 * the window it stands at the last place that is worked out, and a frame of a file waits for its own.
 */
import { placeOfSaved, WHOLE_SHARE, type Geodetic } from '@miltiadis/domain';
import { shownOf, type Moment } from '@/entities/moment/index.ts';
import { newestOnly } from '@/shared/lib/index.ts';
import type { AnalysisSettingsStore } from './analysis-settings.ts';
import { askLine, type LineAnswer, type LineQuestion, type Service } from './answers.ts';
import { isOffMap, type Kept } from './kept.ts';
import type { TerrainTools } from './terrain-tools.ts';

export interface Changed {
  readonly b: Geodetic | null;
  readonly targetMm: number;
  /** UNITS: 0 to 1, of its usual strength. */
  readonly strength: number;
}

const mix = (a: number, b: number, share: number): number => a + (b - a) * share;

/** What the changes that have begun by `moment` make of `kept`. */
export function changedAt(
  { id, b, targetMm }: Pick<Kept, 'id' | 'b' | 'targetMm'>,
  moment: Moment,
): Changed {
  const { changes } = shownOf(moment, { of: 'kept', id });
  return changes.reduce<Changed>(
    (now, { step: { change }, share: done }) => {
      if (change === null || done <= 0) return now;
      const share = done / WHOLE_SHARE;
      const to = change.place && placeOfSaved(change.place);
      return {
        b:
          to === null || now.b === null
            ? now.b
            : {
                latDeg: mix(now.b.latDeg, to.latDeg, share),
                lonDeg: mix(now.b.lonDeg, to.lonDeg, share),
              },
        targetMm: Math.round(mix(now.targetMm, change.targetMm ?? now.targetMm, share)),
        strength: mix(now.strength, (change.strengthPct ?? now.strength * 100) / 100, share),
      };
    },
    { b, targetMm, strength: 1 },
  );
}

/** A line on its way to another target. */
export interface TurnedLine {
  readonly b: Geodetic;
  readonly answer: LineAnswer | null;
}
type Line = Pick<Kept, 'id' | 'kind' | 'a' | 'observerMm' | 'targetMm'>;

export interface Turned {
  /** `line` with its end at `b`, or at the last place on the way there that has an answer. */
  readonly lineTo: (line: Line, b: Geodetic) => TurnedLine;
  /**
   * Works out where the lines of `kept` point at `moment`; it resolves once `lineTo` has all of it.
   *
   * @throws After all lines were asked, when an answer failed, or the pack or a setting changed meanwhile: a
   * frame without it would be wrong. A line that can have no answer, such as one too long, is no failure.
   */
  readonly ready: (kept: readonly Kept[], moment: Moment) => Promise<void>;
  /** The same for the window, where only the newest moment counts. */
  readonly ask: (kept: readonly Kept[], moment: Moment) => void;
  /** Resolves once nothing that was asked for is being worked out. */
  readonly settled: () => Promise<void>;
  /** Calls `heard` with each answer that `ask` brought; the result ends it. */
  readonly onAnswer: (heard: () => void) => () => void;
}

/** Answers that are held; a paused window and a file in the making need one each for a line. */
const MOST_ANSWERS = 512;

function createTurned(terrain: Service, settings: Pick<AnalysisSettingsStore, 'store'>): Turned {
  /** By the question; the oldest first. */
  const answers = new Map<string, TurnedLine>();
  /** The last one of each line. */
  const last = new Map<number, TurnedLine>();
  const listeners = new Set<() => void>();
  const forget = (): void => {
    answers.clear();
    last.clear();
  };
  terrain.store.subscribe(forget);
  settings.store.subscribe(forget);

  const questionOf = (
    { kind, a, observerMm, targetMm }: Line,
    b: Geodetic,
  ): LineQuestion | null => {
    const { blockMode, isCurved } = settings.store.getState();
    return kind === 'view' ? null : { kind, a, b, observerMm, targetMm, blockMode, isCurved };
  };
  const ready: Turned['ready'] = async (kept, moment) => {
    let isComplete = true;
    for (const line of kept) {
      if (isOffMap(line)) continue;
      const { b } = changedAt(line, moment);
      const question = b !== null && b !== line.b ? questionOf(line, b) : null;
      const key = JSON.stringify(question);
      const state = terrain.store.getState();
      if (b === null || question === null || answers.has(key)) continue;
      if (state.status !== 'ready') {
        // A pack without heights has no answers at all; one that opens or broke has them, but not now.
        if (state.status === 'opening' || state.status === 'failed') isComplete = false;
        continue;
      }
      const chosen = settings.store.getState();
      const found = await askLine(terrain, state.frame, question);
      // Of another pack, or reckoned in another way.
      if (terrain.store.getState() !== state || settings.store.getState() !== chosen) {
        throw new Error('turned: overtaken');
      }
      // Not held, so that the next one to ask tries again.
      if (found === 'failed') {
        isComplete = false;
        continue;
      }
      const turned = { b, answer: typeof found === 'string' ? null : found };
      const [oldest] = answers.keys();
      if (answers.size >= MOST_ANSWERS && oldest !== undefined) answers.delete(oldest);
      answers.set(key, turned);
      last.set(line.id, turned);
    }
    if (!isComplete) throw new Error('turned: no answer');
  };
  const asked = newestOnly(async ([kept, moment]: Parameters<Turned['ready']>) => {
    const before = [...answers.keys()].at(-1);
    // The window keeps the last place that has an answer.
    await ready(kept, moment).catch(() => undefined);
    if ([...answers.keys()].at(-1) !== before) for (const heard of listeners) heard();
  });
  return {
    lineTo: (line, b) =>
      answers.get(JSON.stringify(questionOf(line, b))) ?? last.get(line.id) ?? { b, answer: null },
    ready,
    ask(kept, moment) {
      if (kept.some((each) => changedAt(each, moment).b !== each.b)) asked([kept, moment]);
    },
    settled: asked.idle,
    onAnswer(heard) {
      listeners.add(heard);
      return () => listeners.delete(heard);
    },
  };
}

const ofTools = new WeakMap<TerrainTools, Turned>();

/** The one of `tools`: the window and a file that is saved share its answers. */
export function turnedOf(tools: TerrainTools, terrain: Service): Turned {
  let found = ofTools.get(tools);
  if (found === undefined) {
    found = createTurned(terrain, tools.settings);
    ofTools.set(tools, found);
  }
  return found;
}
