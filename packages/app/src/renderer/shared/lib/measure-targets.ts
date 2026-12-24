/**
 * The size of every interactive element of a page against `--size-target-min`, 44 by 44 CSS pixels
 * (STD-A11Y-02; M0 plan 8).
 *
 * @remarks
 * Owns: what counts as interactive, what is measured for it and the comparison. Canary S-11 and the
 * end-to-end journeys use this one function. Nothing of the application calls it, so no shipped
 * build holds it.
 * Does not own: opening what is to be measured (the caller).
 * Runs in: Electron renderer. The journeys send the function's source to the page
 * (`page.evaluate`), so it uses nothing from outside its own body.
 */

/**
 * Measures the interactive elements that the page shows now. A hidden input is measured by the label
 * around it, which is what a pointer presses; what only a screen reader reads is left out.
 *
 * @param into - Collects across calls, one entry per element: `null`, or the element that is too
 * small with its size.
 * @returns How many elements `into` holds, and those under the minimum.
 */
export function measureTargets(into = new Map<Element, string | null>()): {
  measured: number;
  under: string[];
} {
  const interactive =
    'button, a[href], input, select, textarea, [role="button"], [role="menuitem"], ' +
    '[tabindex]:not([tabindex="-1"])';
  // True inside React Aria's `VisuallyHidden`: nothing there is a target for a pointer.
  const isScreenReaderOnly = (element: Element): boolean => {
    for (let node: Element | null = element; node !== null; node = node.parentElement) {
      const { width, height, overflow } = getComputedStyle(node);
      if (width === '1px' && height === '1px' && overflow === 'hidden') return true;
    }
    return false;
  };
  const minimum = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue('--size-target-min'),
  );
  for (const found of document.querySelectorAll(interactive)) {
    const element = found.matches('input') ? (found.closest('label') ?? found) : found;
    if (isScreenReaderOnly(element)) continue;
    const { width, height } = element.getBoundingClientRect();
    const name = element.getAttribute('aria-label') ?? element.textContent;
    into.set(
      element,
      width >= minimum && height >= minimum
        ? null
        : `${name === '' ? element.tagName : name} ${width.toFixed(1)}x${height.toFixed(1)}`,
    );
  }
  return { measured: into.size, under: [...into.values()].filter((small) => small !== null) };
}
