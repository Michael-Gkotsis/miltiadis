import { expect, test } from 'vitest';
import {
  defaultKeyOf,
  holderOf,
  isChangeable,
  ownKeyOf,
  pressesOf,
  textOfOwnKey,
  withKey,
  type OwnKeys,
  type Shortcut,
} from './shortcuts.ts';

/** Every key with the shortcuts that answer to it, whichever `Shift` is held. */
function answers(own: OwnKeys): string[][] {
  const byKey = new Map<string, string[]>();
  for (const [name, presses] of Object.entries(pressesOf(own))) {
    for (const press of presses) {
      const key = JSON.stringify({ ...press, anyShift: undefined });
      byKey.set(key, [...(byKey.get(key) ?? []), name]);
    }
  }
  return [...byKey.values()];
}
const held = { ctrlKey: false, altKey: false, shiftKey: false, metaKey: false };

test('no key ever does two things, whatever keys a planner chooses', { tags: ['hot:view'] }, () => {
  expect(answers({}).filter((names) => names.length > 1)).toEqual([]);

  // Distance takes the key of the rings, which take that of distance.
  const swapped = withKey({}, 'distance', 'KeyC');
  expect(swapped).toEqual({ distance: 'KeyC', rings: 'KeyD' });
  expect(answers(swapped).filter((names) => names.length > 1)).toEqual([]);
  // Swapped once more, nothing differs from the start and nothing is kept.
  expect(withKey(swapped, 'distance', 'KeyD')).toEqual({});

  // Each changeable shortcut on the key of every other one, one after the other.
  // SAFETY: the names of the table.
  const names = (Object.keys(pressesOf({})) as Shortcut[]).filter(isChangeable);
  let own: OwnKeys = {};
  for (const name of names) {
    for (const other of names) {
      const key = defaultKeyOf(other);
      if (key !== undefined && holderOf(own, name, key) !== undefined)
        own = withKey(own, name, key);
    }
    expect(answers(own).filter((each) => each.length > 1)).toEqual([]);
    expect(Object.values(pressesOf(own)).every((presses) => presses.length > 0)).toBe(true);
  }
});

test(
  'a key goes by its place, and one that a slip or the system would misuse cannot be chosen',
  { tags: ['hot:view'] },
  () => {
    expect(ownKeyOf({ ...held, code: 'KeyD' })).toBe('KeyD');
    const both = ownKeyOf({ ...held, ctrlKey: true, shiftKey: true, code: 'KeyD' });
    expect(both).toBe('Ctrl+Shift+KeyD');
    expect(textOfOwnKey('Ctrl+Shift+KeyD')).toBe('Ctrl + Shift + D');
    expect(ownKeyOf({ ...held, altKey: true, code: 'KeyD' })).toBe('Alt+KeyD');
    const refused = [
      { ...held, code: 'Digit1' },
      { ...held, ctrlKey: true, altKey: true, code: 'KeyD' },
      { ...held, altKey: true, shiftKey: true, code: 'KeyD' },
      { ...held, ctrlKey: true, code: 'KeyW' },
    ];
    expect(refused.map(ownKeyOf)).toEqual([null, null, null, null]);
    // Undo keeps its key: who asks for it is told whose it is.
    expect(holderOf({}, 'distance', 'Ctrl+KeyZ')).toBe('undoPoint');
    expect(isChangeable('undoPoint')).toBe(false);
  },
);
