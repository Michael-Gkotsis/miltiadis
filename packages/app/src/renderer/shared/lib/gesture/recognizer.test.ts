import { expect, test } from 'vitest';
import { IDLE, step, timeoutDueAt, type GestureEvent, type GestureState } from './recognizer.ts';

type Pointer = 'mouse' | 'touch' | 'pen';

const down = (t: number, pointer: Pointer, x: number, id = 1, secondary = false): GestureEvent => ({
  type: 'down',
  t,
  id,
  pointer,
  secondary,
  x,
  y: 0,
});
const move = (t: number, x: number, id = 1): GestureEvent => ({ type: 'move', t, id, x, y: 0 });
const up = (t: number, x: number, id = 1): GestureEvent => ({ type: 'up', t, id, x, y: 0 });
const timeout = (t: number): GestureEvent => ({ type: 'timeout', t });

/** The gestures of a sequence as short words: the type, and the pointer of a long press. */
function gesturesOf(events: readonly GestureEvent[]): string[] {
  let state: GestureState = IDLE;
  const out: string[] = [];
  for (const event of events) {
    const result = step(state, event);
    state = result.state;
    if (result.out === null) continue;
    out.push(result.out.type === 'longPress' ? `longPress:${result.out.pointer}` : result.out.type);
  }
  return out;
}

// The thresholds are those of M1 plan 4.11: 500 ms, 300 ms, 24 px, 8 px for touch and pen, 3 px mouse.
const SEQUENCES: readonly (readonly [string, readonly GestureEvent[], readonly string[]])[] = [
  ['a tap', [down(0, 'touch', 0), up(90, 0)], ['tap']],
  [
    'two taps within 300 ms and 24 px',
    [down(0, 'mouse', 0), up(90, 0), down(390, 'mouse', 24), up(450, 24)],
    ['tap', 'doubleTap'],
  ],
  [
    'a second tap too late',
    [down(0, 'mouse', 0), up(90, 0), down(391, 'mouse', 0), up(450, 0)],
    ['tap', 'tap'],
  ],
  [
    'a second tap too far',
    [down(0, 'touch', 0), up(90, 0), down(200, 'touch', 25), up(250, 25)],
    ['tap', 'tap'],
  ],
  [
    'a second press that drags',
    [down(0, 'touch', 0), up(90, 0), down(200, 'touch', 0), move(220, 9), up(240, 9)],
    ['tap', 'dragStart', 'dragEnd'],
  ],
  [
    'a finger held for 500 ms, then lifted',
    [down(0, 'touch', 0), timeout(500), move(600, 40), up(700, 40)],
    ['longPress:touch'],
  ],
  ['a timeout that comes early', [down(0, 'pen', 0), timeout(499), up(499, 0)], ['tap']],
  [
    'a finger lifted after 500 ms before the timeout arrived',
    [down(0, 'touch', 0), up(520, 0)],
    ['longPress:touch'],
  ],
  [
    'a mouse button held for long still drags',
    [down(0, 'mouse', 0), timeout(500), move(900, 4), up(950, 4)],
    ['dragStart', 'dragEnd'],
  ],
  ['a finger that rests within 8 px', [down(0, 'touch', 0), move(50, 8), up(90, 8)], ['tap']],
  [
    'a finger that moves 9 px',
    [down(0, 'touch', 0), move(50, 9), move(60, 30), up(90, 30)],
    ['dragStart', 'dragMove', 'dragEnd'],
  ],
  ['a mouse that rests within 3 px', [down(0, 'mouse', 0), move(50, 3), up(90, 3)], ['tap']],
  ['a right click', [down(0, 'mouse', 0, 1, true), up(90, 0)], ['longPress:mouse']],
  [
    'a right-button drag, which rotates the map',
    [down(0, 'mouse', 0, 1, true), move(50, 40), move(60, 60), up(900, 60)],
    [],
  ],
  [
    'a second finger ends a drag, and what the two do next means nothing',
    [
      down(0, 'touch', 0, 1),
      move(20, 20, 1),
      down(30, 'touch', 90, 2),
      move(40, 60, 1),
      up(50, 60, 1),
      down(60, 'touch', 10, 3),
      up(70, 10, 3),
      up(80, 90, 2),
      down(400, 'touch', 0, 4),
      up(450, 0, 4),
    ],
    ['dragStart', 'cancel', 'tap'],
  ],
  [
    'Esc during a drag, with the button still down',
    [down(0, 'mouse', 0), move(20, 20), { type: 'escape', t: 30 }, move(40, 60), up(50, 60)],
    ['dragStart', 'cancel'],
  ],
  [
    'a window that loses focus during a drag never sends the release',
    [
      down(0, 'touch', 0, 1),
      move(20, 20, 1),
      { type: 'blur', t: 30 },
      down(90, 'touch', 0, 2),
      up(120, 0, 2),
    ],
    ['dragStart', 'cancel', 'tap'],
  ],
  [
    'a window that loses focus between two gestures',
    [down(0, 'mouse', 0), up(20, 0), { type: 'blur', t: 30 }],
    ['tap'],
  ],
  ['the context-menu key', [{ type: 'menukey', t: 0, x: 5, y: 5 }], ['longPress:keyboard']],
];

test(
  'mouse, touch and pen sequences give the gestures of the plan',
  { tags: ['exit:M01-X04'] },
  () => {
    for (const [name, events, gestures] of SEQUENCES) {
      expect.soft(gesturesOf(events), name).toEqual(gestures);
    }
    // When the caller has to feed the timeout: only a finger or a pen becomes a long press by waiting.
    const due = (event: GestureEvent): number | null => timeoutDueAt(step(IDLE, event).state);
    expect.soft(due(down(100, 'touch', 0))).toBe(600);
    expect.soft(due(down(100, 'mouse', 0))).toBeNull();
    expect
      .soft(due(down(100, 'pen', 0, 1, true)), 'a pen with its button is a right click')
      .toBeNull();
  },
);
