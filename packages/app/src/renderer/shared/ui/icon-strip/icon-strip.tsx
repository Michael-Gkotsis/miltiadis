import type { ReactNode } from 'react';
import { ToggleButton } from 'react-aria-components/ToggleButton';
import { Toolbar } from 'react-aria-components/Toolbar';
import { Tooltip } from '../tooltip/tooltip.tsx';
import styles from './icon-strip.module.css';

export interface IconStripItem<Id extends string> {
  readonly id: Id;
  readonly label: string;
  /** A 24-unit stroke glyph with `aria-hidden`. */
  readonly icon: ReactNode;
  /** The key that does the same, for the tooltip. */
  readonly shortcut?: string | undefined;
}

export interface IconStripProps<Id extends string> {
  /** The accessible name. */
  readonly label: string;
  readonly items: readonly IconStripItem<Id>[];
  /** The one that is on; a press on it is told too. */
  readonly selected: Id | null;
  readonly onPress: (id: Id) => void;
  /** The id of the element of an item, to bring the focus back to it. */
  readonly elementId: (id: Id) => string;
}

/**
 * A column of icons, each with its word, that stays at the edge of the window: one `Tab` stop, the arrow
 * keys move inside it.
 */
export function IconStrip<Id extends string>(props: IconStripProps<Id>) {
  const { label, items, selected, onPress, elementId } = props;
  return (
    <Toolbar aria-label={label} orientation="vertical" className={styles['strip'] ?? ''}>
      {items.map((item) => (
        <Tooltip
          key={item.id}
          text={item.label}
          {...(item.shortcut === undefined ? {} : { shortcut: item.shortcut })}
        >
          {() => (
            <ToggleButton
              id={elementId(item.id)}
              className={styles['item'] ?? ''}
              isSelected={item.id === selected}
              onChange={() => {
                onPress(item.id);
              }}
            >
              {item.icon}
              <span>{item.label}</span>
            </ToggleButton>
          )}
        </Tooltip>
      ))}
    </Toolbar>
  );
}
