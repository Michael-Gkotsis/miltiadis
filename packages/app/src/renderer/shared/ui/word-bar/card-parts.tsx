/**
 * What stands in the cards of the bar: sections, tiles for tools and switches, and rows for windows.
 *
 * @remarks
 * Owns: how these look, their names for a screen reader, and which of them close the card.
 * Does not own: the card itself (`word-bar.tsx`) or what a press does.
 * Runs in: Electron renderer.
 */
import { use, type ReactNode } from 'react';
import { Button } from 'react-aria-components/Button';
import { ToggleButton } from 'react-aria-components/ToggleButton';
import { Tooltip } from '../tooltip/tooltip.tsx';
import { CardContext } from './card-context.ts';
import styles from './card-parts.module.css';

export interface CardSectionProps {
  /** The heading; without one the section is only set apart. */
  readonly title?: string;
  /** `tiles` side by side, `rows` under one another. */
  readonly as?: 'tiles' | 'rows';
  readonly children: ReactNode;
}

/** A part of a card with its heading. */
export function CardSection({ title, as = 'rows', children }: CardSectionProps) {
  return (
    <div className={styles['section']} role="group" {...(title && { 'aria-label': title })}>
      {title !== undefined && <h2 className={styles['title']}>{title}</h2>}
      <div className={styles[as]}>{children}</div>
    </div>
  );
}

interface CardItemProps {
  readonly label: string;
  /** A 24-unit stroke glyph, or a short word that is drawn by a style. */
  readonly icon?: ReactNode;
  /** The key that does the same. */
  readonly shortcut?: string | undefined;
  readonly isDisabled?: boolean;
  readonly onPress: () => void;
}

export interface CardTileProps extends CardItemProps {
  /** What it is for, or why it cannot be used now, in the tooltip. */
  readonly hint?: string;
  /** The letter in its corner, if it is not `shortcut` itself. */
  readonly letter?: string | undefined;
  /** The accessible name, where it is not `label` with `shortcut` in brackets. */
  readonly name?: string;
  /** A tool in hand, or a layer that is shown. */
  readonly isSelected?: boolean;
  /** The card stays, because more than one of its tiles may be wanted. */
  readonly staysOpen?: boolean;
}

/** A tool or a switch, as a glyph over its name. */
export function CardTile(props: CardTileProps) {
  const { label, icon, shortcut, hint, letter, isSelected, isDisabled = false } = props;
  const { staysOpen = false, onPress } = props;
  const { name = shortcut === undefined ? label : `${label} (${shortcut})` } = props;
  const close = use(CardContext);
  const Element = isSelected === undefined ? Button : ToggleButton;
  const corner = letter ?? (shortcut?.length === 1 ? shortcut : undefined);
  return (
    <Tooltip
      text={label}
      {...(shortcut === undefined ? {} : { shortcut })}
      {...(hint === undefined ? {} : { hint })}
    >
      {(describedBy) => (
        <Element
          aria-label={name}
          {...(isSelected === undefined ? {} : { isSelected })}
          {...(describedBy === undefined ? {} : { 'aria-describedby': describedBy })}
          {...(corner === undefined ? {} : { 'data-key': corner })}
          isDisabled={isDisabled}
          className={styles['tile'] ?? ''}
          onPress={() => {
            if (!staysOpen) close();
            onPress();
          }}
        >
          <span className={styles['glyph']} aria-hidden="true">
            {icon}
          </span>
          {label}
        </Element>
      )}
    </Tooltip>
  );
}

export interface CardRowProps extends CardItemProps {
  /** A line under the name. */
  readonly description?: string;
}

/** What opens a window or a list, or acts at once; it closes the card. */
export function CardRow(props: CardRowProps) {
  const { label, icon, shortcut, description, isDisabled = false, onPress } = props;
  const close = use(CardContext);
  return (
    <Button
      className={styles['row'] ?? ''}
      isDisabled={isDisabled}
      onPress={() => {
        close();
        onPress();
      }}
    >
      <span className={styles['glyph']} aria-hidden="true">
        {icon}
      </span>
      <span className={styles['words']}>
        {label}
        {description !== undefined && (
          // The space keeps the two lines apart where they are read as one name.
          <span className={styles['description']}>{` ${description}`}</span>
        )}
      </span>{' '}
      {shortcut !== undefined && <kbd className={styles['key']}>{shortcut}</kbd>}
    </Button>
  );
}
