import { useEffect, useRef, type FocusEvent, type MouseEvent, type ReactNode } from 'react';
import { EyeGlyph } from '../glyphs.tsx';
import { IconButton } from '../icon-button/icon-button.tsx';
import styles from './group-list.module.css';

/** The place that a menu opens at, as `ContextMenu` takes it. */
export interface MenuPlace {
  readonly x: number;
  readonly y: number;
  readonly pointer?: string;
}

/** The field that stands in the place of a name while it is typed. */
export interface Renaming {
  /** The accessible name of the field. */
  readonly label: string;
  readonly value: string;
  /** Told once: what was typed, or `null` where `Esc` took it back. */
  readonly onDone: (typed: string | null) => void;
}

interface EntryProps {
  readonly label: string;
  /** Not on the map now. */
  readonly isOff: boolean;
  /** Said and shown where it is locked. */
  readonly lockedLabel?: string | undefined;
  readonly renaming?: Renaming | undefined;
  /** What the eye does. */
  readonly eyeLabel: string;
  readonly onEye: () => void;
  readonly menuLabel: string;
  /** By its button, a right click, a long press or the context-menu key. */
  readonly onMenu: (at: MenuPlace) => void;
}

export interface GroupRowProps extends EntryProps {
  readonly detail: string;
  /** How it looks on the map. */
  readonly picture: ReactNode;
  readonly isSelected: boolean;
  /** Whether it is ticked, while several are being chosen; else `null`. */
  readonly isTicked: boolean | null;
  readonly onPress: () => void;
  /** Told when a mouse or the keyboard comes to the row, and when it leaves. */
  readonly onHint?: ((isOn: boolean) => void) | undefined;
}

export interface GroupHeaderProps extends EntryProps {
  /** How many it holds, or what else is said behind the name. */
  readonly detail: string;
  readonly isFolded: boolean;
  readonly onToggle: () => void;
  /** What is drawn next goes into it; the words say so. */
  readonly isNext?: boolean;
}

const DOTS = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 5h.01M12 12h.01M12 19h.01" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

function NameField({ label, value, onDone }: Renaming) {
  const field = useRef<HTMLInputElement>(null);
  const isDone = useRef(false);
  useEffect(() => {
    // A frame later: the menu that asked for it gives the focus back first.
    const frame = requestAnimationFrame(() => {
      field.current?.focus();
      field.current?.select();
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);
  const done = (typed: string | null): void => {
    if (isDone.current) return;
    isDone.current = true;
    onDone(typed);
  };
  return (
    <input
      ref={field}
      aria-label={label}
      className={styles['field']}
      defaultValue={value}
      autoComplete="off"
      spellCheck={false}
      onBlur={(event) => {
        done(event.currentTarget.value);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') done(event.currentTarget.value);
        if (event.key === 'Escape') done(null);
        event.stopPropagation();
      }}
    />
  );
}

function LockGlyph({ label }: { readonly label: string }) {
  return (
    <svg className={styles['lock']} viewBox="0 0 24 24" role="img" aria-label={label}>
      <path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
    </svg>
  );
}

/** The eye and the menu at the end, and the menu wherever else it is asked for. */
function useEntry({ isOff, eyeLabel, onEye, menuLabel, onMenu }: EntryProps) {
  const box = useRef<HTMLDivElement>(null);
  const controls = (
    <>
      <IconButton label={eyeLabel} words="" icon={<EyeGlyph isCrossed={isOff} />} onPress={onEye} />
      <IconButton
        label={menuLabel}
        words=""
        icon={DOTS}
        onPress={() => {
          const rect = box.current?.getBoundingClientRect();
          if (rect !== undefined) onMenu({ x: rect.right - rect.height, y: rect.bottom });
        }}
      />
    </>
  );
  const events = {
    ref: box,
    onContextMenu: (event: MouseEvent) => {
      if (event.target instanceof HTMLInputElement) return;
      event.preventDefault();
      const rect = box.current?.getBoundingClientRect();
      // The context-menu key has no place of its own.
      const isByKey = event.button !== 2 && event.clientX === 0 && event.clientY === 0;
      if (isByKey && rect !== undefined)
        onMenu({ x: rect.left + rect.height, y: rect.bottom, pointer: 'keyboard' });
      else onMenu({ x: event.clientX, y: event.clientY });
    },
  };
  return { controls, events };
}

/** The header of a group in a `GroupList`: folds it, shows and hides it, and opens its menu. */
export function GroupHeader(props: GroupHeaderProps) {
  const { label, detail, isOff, lockedLabel, renaming, isFolded, onToggle, isNext = false } = props;
  const { controls, events } = useEntry(props);
  return (
    <div className={styles['header']} data-off={isOff || undefined} {...events}>
      {renaming === undefined ? (
        <h3 className={styles['heading']}>
          <button
            type="button"
            data-press
            className={styles['fold']}
            aria-expanded={!isFolded}
            onClick={onToggle}
          >
            <svg
              className={styles['chevron']}
              data-folded={isFolded || undefined}
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
            <span className={styles['name']}>{label}</span>
            <span className={styles['count']} data-next={isNext || undefined}>
              {detail}
            </span>
          </button>
        </h3>
      ) : (
        <NameField {...renaming} />
      )}
      {lockedLabel !== undefined && <LockGlyph label={lockedLabel} />}
      {controls}
    </div>
  );
}

/** One row of a `GroupList`. */
export function GroupRow(props: GroupRowProps) {
  const { label, detail, picture, isSelected, isTicked, isOff, lockedLabel, renaming } = props;
  const { onPress, onHint } = props;
  const { controls, events } = useEntry(props);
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
  return (
    <div
      className={styles['row']}
      data-selected={isSelected || undefined}
      data-off={isOff || undefined}
      onPointerEnter={() => {
        say(true);
      }}
      onPointerLeave={() => {
        say(false);
      }}
      onFocus={(event: FocusEvent) => {
        if (event.target.matches(':focus-visible')) say(true);
      }}
      onBlur={() => {
        say(false);
      }}
      {...events}
    >
      {isTicked !== null && (
        <svg
          className={styles['tick']}
          data-on={isTicked || undefined}
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          {isTicked && <path d="M5 12.5l4.5 4.5L19 7.5" />}
        </svg>
      )}
      <span className={styles['picture']} aria-hidden="true">
        {picture}
      </span>
      {renaming === undefined ? (
        <button
          type="button"
          data-press
          className={styles['press']}
          aria-pressed={isSelected}
          onClick={onPress}
        >
          <span className={styles['name']} title={label}>
            {label}
          </span>
          {detail !== '' && (
            <span className={styles['detail']} title={detail}>
              {detail}
            </span>
          )}
        </button>
      ) : (
        <NameField {...renaming} />
      )}
      {lockedLabel !== undefined && <LockGlyph label={lockedLabel} />}
      {controls}
    </div>
  );
}
