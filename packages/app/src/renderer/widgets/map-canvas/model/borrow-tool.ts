/**
 * Borrowing a tool: its key held while the pointer draws, and let go to have the earlier tool back
 * (ADR-0087).
 *
 * @remarks
 * Owns: when a held key borrows, and when the earlier tool comes back.
 * Does not own: which key is which (`shared/lib/keys/shortcuts.ts`), taking up a tool (the listeners of the
 * features) or listening (`../ui/use-borrowing.ts`).
 * Runs in: Electron renderer.
 *
 * INVARIANT: a key that comes up without a press on the map in between changes nothing, so a short
 * press takes a tool up and keeps it. Nor does one that comes up while the tool has only begun: who
 * types fast is still letting go of the key at the first point.
 */
export interface BorrowParts<Tool> {
  /** The tool in hand. */
  readonly current: () => Tool;
  /** Ends what the borrowed tool was drawing and takes `tool` up. */
  readonly giveBack: (tool: Tool) => void;
  /** The tool in hand has put down too little to end it. */
  readonly hasOnlyBegun: () => boolean;
  /** A press is under way, or a label is being typed: the tool is not taken away in the middle. */
  readonly isBusy: () => boolean;
}

export interface Borrowing {
  /**
   * A key of a tool went down, before the tool is taken up. True for a repeat of the held key, which
   * nothing else may see: it would take the tool up anew, or be typed into a label.
   */
  readonly keyDown: (code: string, isOfTool: boolean, isRepeat: boolean) => boolean;
  readonly keyUp: (code: string) => void;
  /** The pointer went down on the map, for the tool in hand. */
  readonly press: () => void;
  /** What `isBusy` told of may be over. */
  readonly settle: () => void;
  /** Keeps the tool in hand: by `Esc`, and when the window loses the keyboard. */
  readonly drop: () => void;
}

export function createBorrowing<Tool>(parts: BorrowParts<Tool>): Borrowing {
  let held: { readonly code: string; readonly before: Tool; isUsed: boolean } | null = null;
  /** Let go while something was under way. */
  let owed: { readonly before: Tool } | null = null;

  const settle = (): void => {
    if (owed === null || parts.isBusy()) return;
    const { before } = owed;
    owed = null;
    if (!parts.hasOnlyBegun()) parts.giveBack(before);
  };
  return {
    keyDown(code, isOfTool, isRepeat) {
      if (isRepeat) return held?.code === code;
      if (!isOfTool) return false;
      // A second tool while one is borrowed: the tool to go back to stays the first.
      const before = held?.isUsed === true ? held.before : parts.current();
      held = { code, before, isUsed: false };
      owed = null;
      return false;
    },
    keyUp(code) {
      if (held?.code !== code) return;
      const { before, isUsed } = held;
      held = null;
      if (!isUsed) return;
      owed = { before };
      settle();
    },
    press() {
      // The key of the tool that was in hand already, or of one that cannot be used now, borrows nothing.
      if (held !== null && parts.current() !== held.before) held.isUsed = true;
    },
    settle,
    drop() {
      held = null;
      owed = null;
    },
  };
}
