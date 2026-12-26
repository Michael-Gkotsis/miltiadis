import { expect, test } from 'vitest';
import {
  closesOrReloads,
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
const withoutKey = (own: OwnKeys): string[] =>
  Object.entries(pressesOf(own)).flatMap(([name, presses]) => (presses.length === 0 ? [name] : []));
/** The commands of the bar at the top that never had a key; every other one has. */
const KEYLESS = ['projectDetails', 'versions', 'picture', 'betterHeights', 'joinPacks', 'mapSheet'];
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
    expect(withoutKey(own)).toEqual(KEYLESS);
  }
});

test(
  'a shortcut without a key gets the one it asks for, and stored keys that clash do not',
  { tags: ['hot:view'] },
  () => {
    const twice = (own: OwnKeys) => answers(own).filter((names) => names.length > 1);
    const keyOf = (own: OwnKeys, name: Shortcut) => pressesOf(own)[name];
    // As after an update that brings a shortcut on a key which a planner had given away.
    const given = { distance: 'KeyF', rings: 'KeyJ' };
    expect(keyOf(given, 'wholeMap')).toEqual([]);
    const back = withKey(given, 'wholeMap', 'KeyF');
    expect(keyOf(back, 'wholeMap')).toEqual([{ code: 'KeyF' }]);
    expect(keyOf(back, 'distance')).toEqual([{ code: 'KeyD' }]);
    // The rings' first key is taken as well: they are left without one, and can be given one.
    const taken = { distance: 'KeyF', rings: 'KeyJ', area: 'KeyC' };
    const without = withKey(taken, 'wholeMap', 'KeyJ');
    expect(keyOf(without, 'rings')).toEqual([]);
    expect(twice(without)).toEqual([]);
    expect(keyOf(withKey(without, 'rings', 'KeyX'), 'rings')).toEqual([{ code: 'KeyX' }]);

    // The same key twice, one that is undo's and one that is kept free: as if they were not stored.
    const clash = { distance: 'KeyJ', rings: 'KeyJ', area: 'Ctrl+KeyZ', text: 'Ctrl+KeyW' };
    expect(twice(clash)).toEqual([]);
    expect(keyOf(clash, 'area')).toEqual([{ code: 'KeyA' }]);
    expect(keyOf(clash, 'text')).toEqual([{ code: 'KeyT' }]);
    // A name of a later version is kept, but not with a key that is given to another.
    expect(withKey({ later: 'KeyJ', other: 'KeyX' }, 'distance', 'KeyJ')).toEqual({
      distance: 'KeyJ',
      other: 'KeyX',
    });
  },
);

test('with single letters off no sign answers without Ctrl or Alt', { tags: ['hot:view'] }, () => {
  const presses = pressesOf({ distance: 'Ctrl+Shift+KeyD' }, false);
  expect(presses.distance).toEqual([{ code: 'KeyD', ctrl: true, shift: true }]);
  expect(presses.northUp).toEqual([]);
  expect(presses.help).toEqual([]);
  expect(presses.guide).toEqual([{ key: 'F1' }]);
  expect(presses.cancel).toEqual([{ key: 'Escape' }]);
  expect(presses.undoPoint).toEqual([{ key: 'Backspace' }]);
  expect(presses.undo).toEqual([{ code: 'KeyZ', ctrl: true }]);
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
    // What closes a window goes by the letter: Greek has the place of `W`, French has `W` elsewhere.
    const closes = (code: string, key: string) =>
      closesOrReloads({ ...held, ctrlKey: true, code, key });
    expect(['w', 'W', 'ς'].map((key) => closes('KeyW', key))).toEqual([true, true, true]);
    expect([closes('KeyZ', 'w'), closes('KeyW', 'z'), closes('Enter', 'Enter')]).toEqual([
      true,
      false,
      false,
    ]);
    // Undo keeps its key: who asks for it is told whose it is.
    expect(holderOf({}, 'distance', 'Ctrl+KeyZ')).toBe('undo');
    expect(isChangeable('undo')).toBe(false);
    expect(isChangeable('redo')).toBe(false);
  },
);
