import { useEffect, useId, useRef, type ReactElement } from 'react';
import styles from './tooltip.module.css';

export interface TooltipProps {
  /** A button; `describedBy` is the id of the hint, for its `aria-describedby`, if there is a hint. */
  readonly children: (describedBy: string | undefined) => ReactElement;
  readonly text: string;
  /** The key that does the same. */
  readonly shortcut?: string;
  /** What it is for, where the name alone does not say. */
  readonly hint?: string;
}

/** How long a pointer rests before the first tooltip; the next one beside it comes at once. */
const DELAY_MS = 500;
const NEXT_MS = 300;
const GAP_PX = 8;

let closedAt = -Infinity;

/**
 * The name of a control beside it, for a mouse and for the keyboard; a finger opens none.
 *
 * A `popover` of the browser, not React Aria's tooltip: that one is put at the end of the page, outside
 * every landmark, where it fails the accessibility check. This one stays beside its button in the
 * document and is still drawn over everything.
 */
export function Tooltip({ children, text, shortcut, hint }: TooltipProps) {
  const hintId = useId();
  const root = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const opening = useRef<number | undefined>(undefined);

  const open = (): void => {
    const button = root.current?.firstElementChild;
    const box = tip.current;
    if (!button || !box?.isConnected) return;
    box.showPopover();
    const at = button.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = box;
    const isRoom = at.right + GAP_PX + width <= window.innerWidth;
    const left = isRoom ? at.right + GAP_PX : at.left - GAP_PX - width;
    const top = Math.min(at.top + (at.height - height) / 2, window.innerHeight - height);
    box.style.left = `${String(Math.round(Math.max(0, left)))}px`;
    box.style.top = `${String(Math.round(Math.max(0, top)))}px`;
  };
  const close = (): void => {
    window.clearTimeout(opening.current);
    if (tip.current?.matches(':popover-open') !== true) return;
    tip.current.hidePopover();
    closedAt = performance.now();
  };
  useEffect(
    () => () => {
      window.clearTimeout(opening.current);
    },
    [],
  );

  return (
    <span
      ref={root}
      className={styles['root']}
      onPointerEnter={({ pointerType }) => {
        if (pointerType === 'touch') return;
        window.clearTimeout(opening.current);
        const isNext = performance.now() - closedAt < NEXT_MS;
        opening.current = window.setTimeout(open, isNext ? 0 : DELAY_MS);
      }}
      onPointerLeave={close}
      onPointerDown={close}
      onFocus={({ target }) => {
        if (target.matches(':focus-visible')) open();
      }}
      onBlur={close}
      onKeyDown={close}
    >
      {children(hint === undefined ? undefined : hintId)}
      <span ref={tip} popover="manual" role="tooltip" className={styles['tooltip']}>
        <span className={styles['name']}>
          {text}
          {shortcut !== undefined && <kbd className={styles['key']}>{shortcut}</kbd>}
        </span>
        {hint !== undefined && (
          <span id={hintId} className={styles['hint']}>
            {hint}
          </span>
        )}
      </span>
    </span>
  );
}
