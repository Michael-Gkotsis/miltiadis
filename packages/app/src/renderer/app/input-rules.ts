/**
 * The input rules of the whole window that a style cannot express (shared decisions 6.3).
 *
 * @remarks
 * Owns: refusing Chromium's own context menu outside text fields, which a long press would open.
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
