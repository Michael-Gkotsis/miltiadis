import type { ReactNode } from 'react';
import { Button } from 'react-aria-components/Button';
import styles from './icon-button.module.css';

export interface IconButtonProps {
  /** The accessible name, and the text shown beside the glyph on a device with touch. */
  readonly label: string;
  /** A 24-unit stroke glyph with `aria-hidden`. */
  readonly icon: ReactNode;
  readonly isDisabled?: boolean;
  readonly onPress?: () => void;
  /** Leaves focus where it is; only for a button whose action has a shortcut too. */
  readonly preventFocusOnPress?: boolean;
  /** `close` inside a `Dialog` closes it. */
  readonly slot?: 'close';
}

export function IconButton({ label, icon, ...props }: IconButtonProps) {
  return (
    <Button {...props} aria-label={label} className={styles['button'] ?? ''}>
      <span className={styles['icon']}>{icon}</span>
      <span className={styles['label']}>{label}</span>
    </Button>
  );
}
