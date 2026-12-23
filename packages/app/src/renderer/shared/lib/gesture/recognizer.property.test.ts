import { seededInts, type SeededInts } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import { IDLE, step, type GestureEvent, type GestureState } from './recognizer.ts';

const STATES = ['idle', 'pressed', 'tapped', 'dragging', 'held'];
const POINTERS = ['mouse', 'touch', 'pen'] as const;
// Weighted by repetition: mostly presses, moves and releases, so that sequences get far.
const TYPES = [
  ...['down', 'down', 'down', 'move', 'move', 'move', 'up', 'up'],
  ...['timeout', 'pointercancel', 'escape', 'blur', 'menukey'],
] as const;

/** The next event of a random stream: short and long pauses, small and large steps. */
function randomEvent(random: SeededInts, t: number, x: number): GestureEvent {
  const type = TYPES[random.below(TYPES.length)] ?? 'move';
  const id = random.below(5) === 0 ? 2 + random.below(2) : 1;
  const step = random.below(4) === 0 ? random.below(60) - 30 : random.below(9) - 4;
  const at = { t, id, x: x + step, y: 0 };
  if (type === 'down') {
    const pointer = POINTERS[random.below(3)] ?? 'touch';
    return { type, ...at, pointer, secondary: random.below(6) === 0 };
  }
  return { type, ...at };
}

test(
  'for random pointer streams a press gives at most one gesture, every drag ends and a second pointer cancels',
  { tags: ['exit:M01-X04'] },
  () => {
    const broken: string[] = [];
    const seen = new Set<string>();
    for (let seed = 1; seed <= 100; seed += 1) {
      const random = seededInts(seed);
      let state: GestureState = IDLE;
      let t = 0;
      let x = 0;
      // The model: the pointer whose press is under way, and what has followed the last `down`.
      let active: number | null = null;
      let followers = 0;
      let dragging = false;
      for (let index = 0; index < 200; index += 1) {
        t += random.below(8) === 0 ? 300 + random.below(400) : random.below(90);
        const event = randomEvent(random, t, x);
        if ('x' in event) x = event.x;
        const { state: next, out } = step(state, event);
        state = next;
        const fail = (rule: string): void => {
          broken.push(`seed ${String(seed)}, event ${String(index)} (${event.type}): ${rule}`);
        };
        if (!STATES.includes(state.name)) fail(`unknown state ${state.name}`);
        if (out !== null) seen.add(out.type);

        if (event.type === 'down') {
          followers = 0;
          if (active !== null && active !== event.id) {
            seen.add('secondPointer');
            if (out?.type !== 'cancel') fail('a second pointer did not cancel');
            active = null;
          } else {
            // A new press, unless pointers of a cancelled gesture are still on the surface.
            active = next.name === 'pressed' ? event.id : null;
          }
        }
        const follows =
          out !== null &&
          (out.type === 'tap' ||
            out.type === 'doubleTap' ||
            out.type === 'dragStart' ||
            (out.type === 'longPress' && out.pointer !== 'keyboard'));
        if (follows) {
          if (active === null) fail(`${out.type} without a press`);
          followers += 1;
          if (followers > 1) fail(`a second ${out.type} after one down`);
        }
        if (out?.type === 'dragStart') dragging = true;
        else if (out?.type === 'dragMove' || out?.type === 'dragEnd') {
          if (!dragging) fail(`${out.type} without a drag`);
          if (out.type === 'dragEnd') dragging = false;
        } else if (out?.type === 'cancel') dragging = false;
        else if (out !== null && dragging) fail(`${out.type} while a drag is open`);
        const released =
          (event.type === 'up' || event.type === 'pointercancel') && event.id === active;
        if (released || event.type === 'escape' || event.type === 'blur') active = null;
      }
      if (step(state, { type: 'blur', t }).out?.type !== 'cancel' && dragging) {
        broken.push(`seed ${String(seed)}: a drag is left open at the end`);
      }
    }
    expect(broken.slice(0, 5)).toEqual([]);
    // The streams reach every gesture and the two-pointer case, or the rules above checked nothing.
    expect([...seen].sort()).toEqual([
      'cancel',
      'doubleTap',
      'dragEnd',
      'dragMove',
      'dragStart',
      'longPress',
      'secondPointer',
      'tap',
    ]);
  },
);
