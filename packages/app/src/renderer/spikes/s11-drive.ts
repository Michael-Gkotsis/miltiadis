/**
 * What the S-11 page does to its own components, and what it measures on them.
 *
 * @remarks
 * Owns: pressing, keys, the focus-trap and focus-restore checks, and the size of every interactive
 * element.
 * Does not own: the page or the pass criterion (`s11.tsx`).
 * Runs in: Electron renderer.
 *
 * The events are made by script, which React Aria handles as it handles a person's: it moves focus
 * itself on `Tab`. Real keys, mouse and touch come with the Playwright suite (M00-T18).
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

/** Runs `look` while the dialog is open. */
export async function whileOpen<T>(overlay: OverlayCase, look: () => T): Promise<T> {
  await open(overlay);
  const seen = look();
  pressKey('Escape');
  await isClosedAndRestored(overlay);
  return seen;
}

const INTERACTIVE =
  'button, a[href], input, select, textarea, [role="button"], [tabindex]:not([tabindex="-1"])';

/** True inside React Aria's `VisuallyHidden`: nothing there is a target for a pointer. */
function isScreenReaderOnly(element: Element): boolean {
  for (let node: Element | null = element; node !== null; node = node.parentElement) {
    const { width, height, overflow } = getComputedStyle(node);
    if (width === '1px' && height === '1px' && overflow === 'hidden') return true;
  }
  return false;
}

/**
 * The size of every interactive element of the page against `--size-target-min` (STD-A11Y-02). A
 * hidden input is measured by the label around it, which is what a pointer presses.
 */
export function measureTargets(into: Map<Element, string | null>): void {
  const target = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue('--size-target-min'),
  );
  for (const found of document.querySelectorAll(INTERACTIVE)) {
    const element = found.matches('input') ? (found.closest('label') ?? found) : found;
    if (isScreenReaderOnly(element)) continue;
    const { width, height } = element.getBoundingClientRect();
    const name = element.getAttribute('aria-label') ?? element.textContent;
    into.set(
      element,
      width >= target && height >= target
        ? null
        : `${name === '' ? element.tagName : name} ${width.toFixed(1)}x${height.toFixed(1)}`,
    );
  }
}
