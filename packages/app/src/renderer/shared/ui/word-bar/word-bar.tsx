/**
 * A bar of words, each of which opens a card under itself (`docs/plans/top-bar.md`).
 *
 * @remarks
 * Owns: the words, where the open card stands, closing it, and going through words and cards by keys.
 * Does not own: which card is open (the caller), or what stands in it (`card-parts.tsx` has its parts).
 * Runs in: Electron renderer.
 */
import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { Button } from 'react-aria-components/Button';
import { Toolbar } from 'react-aria-components/Toolbar';
import { neighbourOf, type Direction } from './neighbour.ts';
import { CardContext } from './card-context.ts';
import styles from './word-bar.module.css';

export interface Word<Id extends string> {
  readonly id: Id;
  readonly label: string;
  /** What stands in its card; called only while the card is open. */
  readonly card: () => ReactNode;
}

export interface WordBarProps<Id extends string> {
  /** The accessible name of the row of words. */
  readonly label: string;
  readonly words: readonly Word<Id>[];
  /** The word whose card is open. */
  readonly openId: Id | null;
  /** Asks for the card of a word, or for none. */
  readonly onOpen: (id: Id | null) => void;
}

const DIRECTIONS: Readonly<Record<string, Direction>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

/** A half of a card that has two beside one another carries this. */
const HALF = '[data-half]';
/** What lies over the card and closes alone: a window or menu, and the list that a choice of the card opens. */
const OVER_CARD = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';
const CAN_FOCUS = 'button:not(:disabled), input:not(:disabled)';

export function WordBar<Id extends string>({ label, words, openId, onOpen }: WordBarProps<Id>) {
  const base = useId();
  const root = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const wasPressHere = useRef(false);
  /** What had the focus before a card was opened: the map, or the word itself for who works by keys. */
  const before = useRef<Element | null>(null);
  /** The word whose card came because the pointer passed: the press that follows is meant to open it. */
  const hovered = useRef<Id | null>(null);
  const cardId = `${base}-card`;
  const wordId = (id: Id): string => `${base}-${id}`;
  const open = words.find(({ id }) => id === openId);

  // Under its word, and moved to the left where the window ends.
  const put = (): void => {
    const word = openId === null ? null : document.getElementById(wordId(openId));
    if (word === null || card.current === null || root.current === null) return;
    const from = root.current.getBoundingClientRect().left;
    const most = window.innerWidth - card.current.offsetWidth;
    const left = Math.min(word.getBoundingClientRect().left, most) - from;
    card.current.style.left = `${String(Math.round(left))}px`;
  };
  useLayoutEffect(put);
  const onResize = useEffectEvent(put);
  const focusFirst = (): void => {
    card.current?.querySelector<HTMLElement>(CAN_FOCUS)?.focus();
  };
  // Who works by keys goes on in the card.
  useEffect(() => {
    if (openId === null) {
      before.current = null;
      return;
    }
    before.current ??= document.activeElement;
    focusFirst();
  }, [openId]);

  /**
   * The focus goes back to where it was, so that a window that is opened from the card gives it back there:
   * after a press by the pointer the map has its keys again, and `Space` presses no word. A field that was
   * being written in does not get it: pressing elsewhere leaves a field, and the next key is a shortcut again.
   */
  const close = (): void => {
    const isWord = root.current?.contains(before.current) === true;
    const place =
      isWord && openId !== null ? document.getElementById(wordId(openId)) : before.current;
    const isField = place instanceof HTMLInputElement || place instanceof HTMLTextAreaElement;
    if (place instanceof HTMLElement && place !== document.body && !isField) place.focus();
    onOpen(null);
  };

  const onPressElsewhere = useEffectEvent(() => {
    onOpen(null);
  });
  const onEscapeElsewhere = useEffectEvent((event: globalThis.KeyboardEvent) => {
    const { target } = event;
    if (event.key !== 'Escape') return;
    // The card hears its own, and what lies over it closes first.
    const isInCard = target instanceof Node && card.current?.contains(target) === true;
    if (isInCard || (target instanceof Element && target.closest(OVER_CARD) !== null)) return;
    // It closes the card and nothing else: the tool in hand stays.
    event.stopPropagation();
    event.preventDefault();
    onOpen(null);
  });
  const isOpen = open !== undefined;
  useEffect(() => {
    if (!isOpen) return undefined;
    const listening = new AbortController();
    const options = { capture: true, signal: listening.signal };
    window.addEventListener(
      'pointerdown',
      () => {
        wasPressHere.current = false;
        // After React has said whether it was here: the list of a choice in the card hangs elsewhere in the
        // page. What was pressed still does what it does.
        window.setTimeout(() => {
          if (!wasPressHere.current && !listening.signal.aborted) onPressElsewhere();
        });
      },
      options,
    );
    window.addEventListener('keydown', onEscapeElsewhere, options);
    window.addEventListener('resize', onResize, options);
    return () => {
      listening.abort();
    };
  }, [isOpen]);

  const beside = (by: 1 | -1): void => {
    const at = words.findIndex(({ id }) => id === openId);
    const next = words[(at + by + words.length) % words.length];
    if (next !== undefined) onOpen(next.id);
  };
  const onCardEscape = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    event.preventDefault();
    close();
  };
  /**
   * Heard before the controls hear it: a choice would take an arrow as "the next value", and going through a
   * card must change nothing. `Space` chooses, as everywhere in a toolbar.
   */
  const onCardArrow = (event: KeyboardEvent): void => {
    const direction = DIRECTIONS[event.key];
    const { target } = event;
    const isPlain = !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey;
    if (direction === undefined || !isPlain || !(target instanceof HTMLElement)) return;
    // The list of a choice hangs outside the card and has its own arrows.
    if (card.current?.contains(target) !== true) return;
    event.preventDefault();
    event.stopPropagation();
    const places = [...card.current.querySelectorAll<HTMLElement>(CAN_FOCUS)];
    const next = neighbourOf(
      places.map((place) => ({
        // The button of a choice of several is a point in its label.
        bounds: (place.closest('label') ?? place).getBoundingClientRect(),
        half: place.closest(HALF),
      })),
      places.indexOf(target),
      direction,
    );
    if (next !== null) places[next]?.focus();
    else if (direction === 'left') beside(-1);
    else if (direction === 'right') beside(1);
    else if (direction === 'up') close();
  };

  /**
   * With a card open, the word that the pointer passes opens its own. Only a movement counts: a pointer at rest
   * "enters" a word as well when a window that lay over it closes.
   */
  const onPass = ({ target, pointerType }: PointerEvent): void => {
    if (pointerType !== 'mouse' || !(target instanceof Element)) return;
    const passed = words.find(({ id }) => target.closest('button')?.id === wordId(id))?.id ?? null;
    if (passed === null) hovered.current = null;
    else if (openId !== null && passed !== openId) {
      hovered.current = passed;
      onOpen(passed);
    }
  };

  return (
    <div
      ref={root}
      className={styles['root']}
      onPointerDownCapture={() => {
        wasPressHere.current = true;
      }}
      onPointerMove={onPass}
      onPointerLeave={({ pointerType }) => {
        // A finger leaves as it is lifted, before its press is told.
        if (pointerType === 'mouse') hovered.current = null;
      }}
    >
      <Toolbar aria-label={label} className={styles['words'] ?? ''}>
        {words.map((word) => (
          <Button
            key={word.id}
            id={wordId(word.id)}
            className={styles['word'] ?? ''}
            preventFocusOnPress
            aria-expanded={word.id === openId}
            {...(word.id === openId ? { 'aria-controls': cardId } : {})}
            onPress={() => {
              const isWanted = word.id !== openId || hovered.current === word.id;
              hovered.current = null;
              if (isWanted) onOpen(word.id);
              else close();
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                if (word.id === openId) focusFirst();
                else onOpen(word.id);
              } else if (event.key === 'Escape' && openId !== null) onOpen(null);
              else event.continuePropagation();
            }}
          >
            {word.label}
            <svg className={styles['chevron']} viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 10l5 5 5-5" />
            </svg>
          </Button>
        ))}
      </Toolbar>
      {open !== undefined && (
        <section
          ref={card}
          key={open.id}
          id={cardId}
          aria-label={open.label}
          className={styles['card']}
          onKeyDownCapture={onCardArrow}
          onKeyDown={onCardEscape}
        >
          <CardContext value={close}>{open.card()}</CardContext>
        </section>
      )}
    </div>
  );
}
