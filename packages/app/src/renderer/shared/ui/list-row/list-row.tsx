import { useEffect, useRef, type FocusEvent, type ReactNode } from 'react';
import styles from './list-row.module.css';

export interface ListProps {
  /** The accessible name. */
  readonly label: string;
  /** `ListRow`s. */
  readonly children: ReactNode;
}

export function List({ label, children }: ListProps) {
  return (
    <ul aria-label={label} className={styles['list']}>
      {children}
    </ul>
  );
}

export interface ListRowProps {
  readonly label: string;
  /** A line under the label: a unit, a source, a shortcut. */
  readonly detail?: string;
  /** A small sign before the text, such as the colour it has on the map. */
  readonly mark?: ReactNode;
  /** One control at the end of the row, such as a remove button. */
  readonly children?: ReactNode;
  /** Makes the text of the row a button that chooses it; `isSelected` says that it is chosen. */
  readonly onPress?: () => void;
  readonly isSelected?: boolean;
  /** What it stands for is not on the map now; the words beside it say so too. */
  readonly isFaded?: boolean;
  /** Told when a mouse or the keyboard comes to the row, and when it leaves. */
  readonly onHint?: (isOn: boolean) => void;
  /** What belongs to the row, under it: a `List` or the fields that change it. */
  readonly below?: ReactNode;
}

/** One entry of a `List`. */
export function ListRow(all: ListRowProps) {
  const {
    label,
    detail,
    mark,
    children,
    onPress,
    isSelected = false,
    onHint,
    below,
    isFaded = false,
  } = all;
  const text = (
    <>
      <span className={styles['label']}>{label}</span>
      {detail !== undefined && detail !== '' && <span className={styles['detail']}>{detail}</span>}
    </>
  );
  // A row that goes while the pointer is on it sends no "leave": it is said here.
  const hint = useRef(onHint);
  const isOn = useRef(false);
  useEffect(() => {
    hint.current = onHint;
  });
  useEffect(
    () => () => {
      if (isOn.current) hint.current?.(false);
    },
    [],
  );
  const say = (next: boolean): void => {
    isOn.current = next;
    onHint?.(next);
  };
  const hinting =
    onHint === undefined
      ? {}
      : {
          onPointerEnter: () => {
            say(true);
          },
          onPointerLeave: () => {
            say(false);
          },
          onFocus: (event: FocusEvent) => {
            if (event.target.matches(':focus-visible')) say(true);
          },
          onBlur: () => {
            say(false);
          },
        };
  return (
    <li className={styles['entry']}>
      <div
        className={styles['row']}
        data-selected={isSelected || undefined}
        data-faded={isFaded || undefined}
        {...hinting}
      >
        {mark}
        {onPress === undefined ? (
          <span className={styles['text']}>{text}</span>
        ) : (
          <button
            type="button"
            className={`${styles['text'] ?? ''} ${styles['press'] ?? ''}`}
            aria-pressed={isSelected}
            onClick={onPress}
          >
            {text}
          </button>
        )}
        {children}
      </div>
      {below}
    </li>
  );
}
