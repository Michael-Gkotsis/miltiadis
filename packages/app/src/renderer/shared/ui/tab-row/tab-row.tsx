import { Toolbar } from 'react-aria-components/Toolbar';
import { ToggleButton } from 'react-aria-components/ToggleButton';
import { Tooltip } from '../tooltip/tooltip.tsx';
import styles from './tab-row.module.css';

export interface TabRowItem<Id extends string> {
  readonly id: Id;
  readonly label: string;
  /** The key that does the same, for the tooltip. */
  readonly shortcut?: string | undefined;
}

export interface TabRowProps<Id extends string> {
  /** The accessible name. */
  readonly label: string;
  readonly items: readonly TabRowItem<Id>[];
  readonly selected: Id;
  /** Told only of another than the one that is shown. */
  readonly onSelect: (id: Id) => void;
}

/** The words over a panel that holds one of several lists: one `Tab` stop, the arrow keys move inside it. */
export function TabRow<Id extends string>({ label, items, selected, onSelect }: TabRowProps<Id>) {
  return (
    <Toolbar aria-label={label} className={styles['tabs'] ?? ''}>
      {items.map(({ id, label: name, shortcut }) => (
        <Tooltip key={id} text={name} isUnder {...(shortcut === undefined ? {} : { shortcut })}>
          {() => (
            <ToggleButton
              className={styles['tab'] ?? ''}
              isSelected={id === selected}
              onChange={() => {
                if (id !== selected) onSelect(id);
              }}
            >
              {name}
            </ToggleButton>
          )}
        </Tooltip>
      ))}
    </Toolbar>
  );
}
