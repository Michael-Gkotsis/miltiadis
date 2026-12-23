/**
 * What the S-11 page does to its own components, and what it measures on them.
 *
 * @remarks
 * Owns: pressing, keys, and the focus-trap, focus-restore and menu checks.
 * Does not own: the page or the pass criterion (`s11.tsx`), or measuring the targets
 * (`../shared/lib/measure-targets.ts`).
 * Runs in: Electron renderer.
 *
 * The events are made by script, which React Aria handles as it handles a person's: it moves focus
 * itself on `Tab`. Real keys and pointers reach a base component with the first journey that opens one
 * in the application.
 */

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** Waits until `holds` is true; false after `timeoutMs`. */
export async function until(holds: () => boolean, timeoutMs = 3000): Promise<boolean> {
  const deadline = performance.now() + timeoutMs;
  while (!holds()) {
    if (performance.now() > deadline) return false;
    await sleep(10);
  }
  return true;
}

/** The button with this text or accessible name, inside `within`. */
export function button(name: string, within: ParentNode = document): HTMLButtonElement {
  const found = [...within.querySelectorAll('button')].find(
    (b) => (b.getAttribute('aria-label') ?? b.textContent) === name,
  );
  if (found === undefined) throw new Error(`no button ${name}`);
  return found;
}

/** Focuses the element and clicks it, which `usePress` takes as a virtual press. */
export function press(element: HTMLElement): void {
  element.focus();
  element.click();
}

/** Sends a key to the focused element. */
export function pressKey(key: 'Tab' | 'Escape', shiftKey = false): void {
  const target = document.activeElement ?? document.body;
  for (const type of ['keydown', 'keyup']) {
    target.dispatchEvent(
      new KeyboardEvent(type, { key, shiftKey, bubbles: true, cancelable: true }),
    );
  }
}

/** A mouse press that starts and ends on `element`. */
export function pointerPress(element: Element): void {
  const init = { bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType: 'mouse' };
  element.dispatchEvent(new PointerEvent('pointerdown', init));
  element.dispatchEvent(new PointerEvent('pointerup', init));
  element.dispatchEvent(new MouseEvent('click', { ...init, detail: 1 }));
}

const dialogNamed = (title: string): HTMLElement | null =>
  [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].find((dialog) => {
    const labelledBy = dialog.getAttribute('aria-labelledby');
    const name =
      dialog.getAttribute('aria-label') ??
      (labelledBy === null ? null : document.getElementById(labelledBy)?.textContent);
    return name === title;
  }) ?? null;

/** One way to open and close an overlay dialog. */
export interface OverlayCase {
  readonly trigger: string;
  readonly title: string;
}

async function open({ trigger, title }: OverlayCase): Promise<HTMLElement> {
  press(button(trigger));
  const isOpen = await until(() => dialogNamed(title)?.contains(document.activeElement) === true);
  const dialog = dialogNamed(title);
  if (!isOpen || dialog === null) throw new Error(`${title} did not open with focus inside`);
  return dialog;
}

const isClosedAndRestored = ({ trigger, title }: OverlayCase): Promise<boolean> =>
  until(() => dialogNamed(title) === null && document.activeElement === button(trigger));

/**
 * Opens the dialog, walks its `count` controls with `Tab` and `Shift+Tab`, and closes it with `Esc`.
 */
export async function checkTrapAndEscape(
  overlay: OverlayCase,
  count: number,
): Promise<{ traps: boolean; escapeClosesAndRestores: boolean }> {
  const dialog = await open(overlay);
  const expected = [...dialog.querySelectorAll<HTMLElement>('button, input')].filter(
    (element) => element.tabIndex >= 0,
  );
  let traps = expected.length === count;
  for (let step = 0; step < 2 * expected.length; step += 1) {
    pressKey('Tab');
    traps &&= document.activeElement === expected[step % expected.length];
  }
  // Backwards from the last: to the one before it, and from the first round to the last.
  for (let step = 1; step <= expected.length; step += 1) {
    pressKey('Tab', true);
    traps &&= document.activeElement === expected.at(-1 - (step % expected.length));
  }
  pressKey('Escape');
  return { traps, escapeClosesAndRestores: await isClosedAndRestored(overlay) };
}

/** Opens the dialog and presses the named button in it: it closes and focus goes back. */
export async function checkCloseButton(overlay: OverlayCase, name: string): Promise<boolean> {
  press(button(name, await open(overlay)));
  return isClosedAndRestored(overlay);
}

/** A press inside keeps a modal dialog open; a press on the ground around it closes it. */
export async function checkOutsidePress(overlay: OverlayCase): Promise<boolean> {
  const dialog = await open(overlay);
  pointerPress(dialog);
  await sleep(100);
  const staysOpen = dialogNamed(overlay.title) !== null;
  const ground = dialog.parentElement?.parentElement;
  if (ground === null || ground === undefined) return false;
  pointerPress(ground);
  return staysOpen && (await isClosedAndRestored(overlay));
}

/**
 * Opens the menu by its button, runs `look` while it is open and closes it with `Esc`: focus goes
 * into the menu and back to the button.
 */
export async function checkMenu(
  { trigger, title }: OverlayCase,
  look: () => void,
): Promise<{ takesFocus: boolean; escapeClosesAndRestores: boolean }> {
  const menu = (): Element | null => document.querySelector(`[role="menu"][aria-label="${title}"]`);
  press(button(trigger));
  const takesFocus = await until(() => menu()?.contains(document.activeElement) === true);
  look();
  pressKey('Escape');
  const escapeClosesAndRestores = await until(
    () => menu() === null && document.activeElement === button(trigger),
  );
  return { takesFocus, escapeClosesAndRestores };
}

/** Runs `look` while the dialog is open. */
export async function whileOpen<T>(overlay: OverlayCase, look: () => T): Promise<T> {
  await open(overlay);
  const seen = look();
  pressKey('Escape');
  await isClosedAndRestored(overlay);
  return seen;
}
