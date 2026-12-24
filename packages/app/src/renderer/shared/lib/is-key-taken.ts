/** Where a letter belongs to what has focus and not to the map and its tools. */
const TAKEN = 'input, textarea, [contenteditable], [role="dialog"], [role="menu"]';

/** True when a key pressed at `target` is not for the map: in a field, a dialog or a menu. */
export function isKeyTaken(target: EventTarget | null): boolean {
  return !(target instanceof Element) || target.closest(TAKEN) !== null;
}
