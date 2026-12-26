import { useEffect, useRef, type RefObject } from 'react';

/** Whether another dialog lies over the one of `dialog`, which then takes no keys. */
const isCovered = (dialog: HTMLElement): boolean =>
  dialog.closest('[inert], [aria-hidden="true"]') !== null;

/**
 * Keeps the keys of an open dialog working when the control that had the focus goes away, such as a button
 * that is replaced when its work is done: the browser then moves the focus to the page, where neither `Esc`
 * nor the arrow keys reach the dialog. The next key brings the focus back, and `Esc` calls `onEscape`.
 */
export function useKeptFocus(onEscape: (() => void) | null): RefObject<HTMLElement | null> {
  const dialog = useRef<HTMLElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const own = dialog.current;
      if (own === null || document.activeElement !== document.body || isCovered(own)) return;
      own.focus();
      if (event.key === 'Escape') onEscape?.();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
    };
  }, [onEscape]);
  return dialog;
}
