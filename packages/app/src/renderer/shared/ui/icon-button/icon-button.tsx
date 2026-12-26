import type { ReactNode } from 'react';
import { Button } from 'react-aria-components/Button';
import { ToggleButton } from 'react-aria-components/ToggleButton';
import { Tooltip } from '../tooltip/tooltip.tsx';
import styles from './icon-button.module.css';

export interface IconButtonProps {
  /** To bring the focus back to it from elsewhere. */
  readonly id?: string;
  /** The accessible name, and the text shown beside the glyph on a device with touch. */
  readonly label: string;
  /** The start of `label`, shown beside the glyph instead of all of it where there is little room. */
  readonly words?: string;
  /**
   * The key that does the same: in the tooltip, in brackets in the accessible name and, if it is a
   * single one, in the corner of the button.
   */
  readonly shortcut?: string | undefined;
  /** What it is for, in the tooltip, where the name alone does not say. */
  readonly hint?: string;
  /** A 24-unit stroke glyph with `aria-hidden`. */
  readonly icon: ReactNode;
  /** Makes the button a toggle with `aria-pressed`, such as a tool that stays chosen. */
  readonly isSelected?: boolean;
  readonly isDisabled?: boolean;
  readonly onPress?: () => void;
  /** Leaves focus where it is; only for a button whose action has a shortcut too. */
  readonly preventFocusOnPress?: boolean;
  /** `close` inside a `Dialog` closes it. */
  readonly slot?: 'close';
}

/** A button with a glyph; its name stands beside it in a tooltip. */
export function IconButton(all: IconButtonProps) {
  const { label, words = label, shortcut, hint, icon, isSelected, ...props } = all;
  const Element = isSelected === undefined ? Button : ToggleButton;
  return (
    <Tooltip
      text={label}
      {...(shortcut === undefined ? {} : { shortcut })}
      {...(hint === undefined ? {} : { hint })}
    >
      {(describedBy) => (
        <Element
          {...props}
          {...(isSelected === undefined ? {} : { isSelected })}
          {...(describedBy === undefined ? {} : { 'aria-describedby': describedBy })}
          aria-label={shortcut === undefined ? label : `${label} (${shortcut})`}
          className={styles['button'] ?? ''}
          {...(shortcut?.length === 1 ? { 'data-key': shortcut } : {})}
        >
          <span className={styles['icon']}>{icon}</span>
          <span className={styles['label']}>{words}</span>
        </Element>
      )}
    </Tooltip>
  );
}
