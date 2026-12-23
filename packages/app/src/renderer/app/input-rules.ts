/**
 * The input rules of the whole window that a style cannot express (shared decisions 6.3).
 *
 * @remarks
 * Owns: refusing Chromium's own context menu outside text fields, which a long press would open, and
 * the Ctrl+Alt shortcuts of the developer surfaces (M0 plan 8).
 * Does not own: the application's context menus (M1), text selection and `touch-action`
 * (`styles/base.css`) or pinch zoom of the page, which Electron leaves off.
 */

const TEXT_FIELD = 'input, textarea, [contenteditable]:not([contenteditable="false"])';

/** Prevents the context menu of `target` everywhere but in a text field. */
export function refuseContextMenu(target: EventTarget): void {
  target.addEventListener('contextmenu', (event) => {
    const from = event.target;
    if (!(from instanceof Element) || from.closest(TEXT_FIELD) === null) event.preventDefault();
  });
}

/**
 * Calls `run` for Ctrl+Alt with the key at `code` (`KeyboardEvent.code`, so the keyboard layout does
 * not move it). AltGr, which some layouts report as Ctrl+Alt, types a character and is left alone.
 */
export function onShortcut(target: Window, code: string, run: () => void): void {
  target.addEventListener('keydown', (event) => {
    if (event.code !== code || !event.ctrlKey || !event.altKey) return;
    if (event.shiftKey || event.metaKey || event.repeat || event.getModifierState('AltGraph'))
      return;
    event.preventDefault();
    run();
  });
}
