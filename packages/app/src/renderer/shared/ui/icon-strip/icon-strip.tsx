import type { ReactNode } from 'react';
import { ToggleButton } from 'react-aria-components/ToggleButton';
import { Toolbar } from 'react-aria-components/Toolbar';
import styles from './icon-strip.module.css';

export interface IconStripItem<Id extends string> {
  readonly id: Id;
  readonly label: string;
  /** A 24-unit stroke glyph with `aria-hidden`. */
  readonly icon: ReactNode;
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
        <ToggleButton
          key={item.id}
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
      ))}
    </Toolbar>
  );
}
