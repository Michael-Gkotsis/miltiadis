import { useStore } from 'zustand';
import { offered, runCommand } from './commands.ts';
import { useKeyOf } from './keymap.ts';
import type { Shortcut } from './shortcuts.ts';

/** What a button needs to do the same as a command. */
export interface CommandProps {
  readonly shortcut: string | undefined;
  /** Nobody offers it now. */
  readonly isDisabled: boolean;
  readonly onPress: () => void;
}

/** Gives a button the key, the state and the act of a command, so that both always do the same. */
export function useCommandOf(): (command: Shortcut) => CommandProps {
  const acts = useStore(offered);
  const keyOf = useKeyOf();
  return (command) => ({
    shortcut: keyOf(command),
    isDisabled: !acts.has(command),
    onPress: () => {
      runCommand(command);
    },
  });
}
