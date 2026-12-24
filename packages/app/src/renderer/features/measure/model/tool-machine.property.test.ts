import type { Geodetic } from '@miltiadis/domain';
import { seededInts, type SeededInts } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import {
  INITIAL_STATE,
  transition,
  type Commit,
  type Tool,
  type ToolEvent,
  type ToolState,
} from './tool-machine.ts';

const TOOLS: readonly Tool[] = ['select', 'distance', 'bearing', 'area', 'rings', 'text'];
// Few places, so that sequences often come back to the same one.
const PLACES: readonly Geodetic[] = [0, 1, 2, 3].map((i) => ({ latDeg: 38 + i, lonDeg: 24 - i }));

/** What a planner does; a drag is one action of several events. */
type Action =
  | { readonly name: 'choose'; readonly tool: Tool }
  | { readonly name: 'tap' | 'doubleTap'; readonly at: Geodetic }
  | { readonly name: 'back' | 'cancel' | 'finish' }
  | { readonly name: 'extend'; readonly from: Geodetic }
  | {
      readonly name: 'drag';
      readonly from: Geodetic;
      readonly via: Geodetic;
      readonly to: Geodetic;
      readonly grab: number | null;
      readonly isAborted: boolean;
    };

/** The plain model: a list of places, with no notion of a drag under way. */
class Model {
  tool: Tool = 'select';
  points: Geodetic[] = [];
  readonly commits: Commit[] = [];

  private get isOnePoint(): boolean {
    return this.tool === 'rings' || this.tool === 'text';
  }

  apply(action: Action): void {
    if (action.name === 'choose') this.tool = action.tool;
    if (action.name === 'choose' || action.name === 'cancel') this.clear();
    if (action.name === 'extend') {
      [this.tool, this.points] = ['distance', [action.from]];
    }
    if (this.tool === 'select') return;
    if (action.name === 'tap') this.tap(action.at);
    if (action.name === 'doubleTap') {
      if (this.tool === 'area' || this.tool === 'distance') this.finish();
      else if (this.tool !== 'text') this.tap(action.at);
    }
    if (action.name === 'finish') this.finish();
    if (action.name === 'back') this.points.pop();
    if (action.name === 'drag' && !action.isAborted) this.drag(action);
  }

  private clear(): void {
    this.points = [];
  }

  private commit(): void {
    if (this.tool !== 'select') this.commits.push({ kind: this.tool, points: this.points });
    this.clear();
  }

  private tap(at: Geodetic): void {
    if (!this.isOnePoint && this.points.at(-1) === at) return;
    this.points.push(at);
    this.settle();
  }

  private settle(isOneDrag = false): void {
    const isWhole = this.tool === 'bearing' || (this.tool === 'distance' && isOneDrag);
    if (this.isOnePoint || (isWhole && this.points.length === 2)) this.commit();
  }

  private finish(): void {
    const needed = { area: 3, distance: 2 }[this.tool as 'area' | 'distance'];
    if (this.points.length >= needed) this.commit();
  }

  private drag({ from, to, grab }: Extract<Action, { name: 'drag' }>): void {
    const isOneDrag = this.points.length === 0;
    if (this.isOnePoint) {
      this.points = [to];
    } else if (grab !== null && grab < this.points.length) {
      this.points[grab] = to;
      if (this.points[grab - 1] === to || this.points[grab + 1] === to) this.points.splice(grab, 1);
    } else {
      if (isOneDrag) this.points.push(from);
      if (this.points.at(-1) !== to) this.points.push(to);
    }
    this.settle(isOneDrag);
  }
}

function eventsOf(action: Action): ToolEvent[] {
  switch (action.name) {
    case 'choose':
      return [{ type: 'choose', tool: action.tool }];
    case 'extend':
      return [{ type: 'extend', from: action.from }];
    case 'tap':
    case 'doubleTap':
      return [{ type: action.name, at: action.at }];
    case 'drag': {
      const { from, via, to, grab, isAborted } = action;
      const end: ToolEvent = isAborted ? { type: 'abort' } : { type: 'dragEnd', at: to };
      // A tap in the middle of a drag cannot happen, and changes nothing if it does.
      const stray: ToolEvent = { type: 'tap', at: from };
      return [{ type: 'dragStart', from, at: via, grab }, stray, { type: 'dragMove', at: to }, end];
    }
    case 'back':
    case 'cancel':
    case 'finish':
      return [{ type: action.name }];
  }
}

function randomAction(random: SeededInts): Action {
  const place = (): Geodetic => PLACES[random.below(PLACES.length)] ?? { latDeg: 0, lonDeg: 0 };
  const kind = random.below(13);
  if (kind === 12) return { name: 'extend', from: place() };
  if (kind === 0) return { name: 'choose', tool: TOOLS[random.below(TOOLS.length)] ?? 'area' };
  if (kind === 1) return { name: 'back' };
  if (kind === 2) return { name: random.below(3) === 0 ? 'cancel' : 'finish' };
  if (kind === 3) return { name: 'doubleTap', at: place() };
  if (kind < 8) return { name: 'tap', at: place() };
  return {
    name: 'drag',
    from: place(),
    via: place(),
    to: place(),
    grab: random.below(3) === 0 ? random.below(3) : null,
    isAborted: random.below(5) === 0,
  };
}

test(
  'random taps, drags and keys leave the machine where a plain list of places would be',
  { tags: ['hot:view'] },
  () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 100; seed += 1) {
      const random = seededInts(seed);
      const model = new Model();
      let state: ToolState = INITIAL_STATE;
      const commits: Commit[] = [];
      for (let index = 0; index < 120; index += 1) {
        const action = randomAction(random);
        model.apply(action);
        for (const event of eventsOf(action)) {
          const next = transition(state, event);
          state = next.state;
          if (next.commit !== null) commits.push(next.commit);
        }
        const where = `seed ${String(seed)}, action ${String(index)} (${action.name})`;
        expect({ points: state.points, commits, drag: state.drag }, where).toEqual({
          points: model.points,
          commits: model.commits,
          drag: null,
        });
      }
      for (const { kind, points } of commits)
        seen.add(`${kind} ${String(Math.min(points.length, 3))}`);
    }
    // The sequences reach a commit of each kind, a path and an area included.
    expect([...seen].sort()).toEqual(
      expect.arrayContaining([
        'area 3',
        'bearing 2',
        'distance 2',
        'distance 3',
        'rings 1',
        'text 1',
      ]),
    );
  },
);
