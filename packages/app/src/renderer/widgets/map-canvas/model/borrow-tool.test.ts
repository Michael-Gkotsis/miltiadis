import { expect, test } from 'vitest';
import { createBorrowing } from './borrow-tool.ts';

function setUp() {
  const hand = { tool: 'select', isBusy: false, hasOnlyBegun: false };
  const borrowing = createBorrowing<string>({
    current: () => hand.tool,
    giveBack: (tool) => {
      hand.tool = tool;
    },
    isBusy: () => hand.isBusy,
    hasOnlyBegun: () => hand.hasOnlyBegun,
  });
  /** The key goes down, and the listener of the tools takes the tool up. */
  const hold = (code: string, tool: string): void => {
    borrowing.keyDown(code, true, false);
    hand.tool = tool;
  };
  return { hand, borrowing, hold };
}

test(
  'a held key borrows its tool only if something was drawn, and never takes it away in the middle',
  { tags: ['hot:view'] },
  () => {
    const { hand, borrowing, hold } = setUp();
    // A short press keeps the tool.
    hold('KeyD', 'distance');
    borrowing.keyUp('KeyD');
    expect.soft(hand.tool).toBe('distance');

    // Held and drawn with, it is given back; its repeats are nobody else's.
    hold('KeyA', 'area');
    borrowing.press();
    expect.soft(borrowing.keyDown('KeyA', true, true)).toBe(true);
    expect.soft(borrowing.keyDown('ArrowUp', false, true)).toBe(false);
    borrowing.keyUp('KeyA');
    expect.soft(hand.tool).toBe('distance');

    // Let go in the middle of a drag, the tool stays until the drag is over.
    hold('KeyA', 'area');
    borrowing.press();
    hand.isBusy = true;
    borrowing.keyUp('KeyA');
    expect.soft(hand.tool).toBe('area');
    hand.isBusy = false;
    borrowing.settle();
    expect.soft(hand.tool).toBe('distance');

    // Typed fast, the key comes up after the first point: the tool stays to go on with.
    hold('KeyA', 'area');
    borrowing.press();
    hand.hasOnlyBegun = true;
    borrowing.keyUp('KeyA');
    expect.soft(hand.tool).toBe('area');
    hand.hasOnlyBegun = false;

    // The key of the tool in hand borrows nothing.
    hold('KeyA', 'area');
    borrowing.press();
    hold('KeyD', 'distance');
    borrowing.keyUp('KeyD');
    expect.soft(hand.tool).toBe('distance');

    // A tool that is taken up meanwhile is the one that was meant.
    hold('KeyA', 'area');
    borrowing.press();
    hand.isBusy = true;
    borrowing.keyUp('KeyA');
    hold('KeyT', 'text');
    hand.isBusy = false;
    borrowing.settle();
    borrowing.keyUp('KeyT');
    expect.soft(hand.tool).toBe('text');

    // Dropped, the tool stays in hand.
    hold('KeyA', 'area');
    borrowing.press();
    borrowing.drop();
    borrowing.keyUp('KeyA');
    expect(hand.tool).toBe('area');
  },
);
