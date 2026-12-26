/**
 * The checks a journey runs on a page it shows: two of accessibility (M0 plan 8; STD-A11Y-02), and that
 * no text is cut off in either language (M2 T155).
 *
 * @remarks
 * Owns: running axe-core on the page and the 44 by 44 check of every interactive element.
 * Does not own: the measuring (`measureTargets`, shared with canary S-11), or what counts as cut off (`clipped.ts`).
 * Runs in: Node 24 (Playwright's runner).
 *
 * axe-core's source is put into the page by the test, through the DevTools protocol; the application
 * never holds it.
 */
import { expect, type Page } from '@playwright/test';
import axe from 'axe-core';
import { measureTargets } from '../../src/renderer/shared/lib/measure-targets.ts';
import { expectUnclipped } from './clipped.ts';

/**
 * Expects no finding of axe-core's rules, no interactive element under the minimum size, and every text
 * whole in English and in Greek. `isOneLanguage` leaves the page in the language it has.
 */
export async function expectAccessible(
  page: Page,
  { isOneLanguage = false }: { readonly isOneLanguage?: boolean } = {},
): Promise<void> {
  await page.evaluate(axe.source);
  const found = await page.evaluate(async () => {
    // SAFETY: the line above has just defined it.
    const { violations } = await (window as unknown as { axe: typeof axe }).axe.run(document);
    return violations.map(
      (violation) =>
        `${violation.id}: ${violation.help} (${violation.nodes.map((node) => node.target.join(' ')).join(', ')})`,
    );
  });
  expect(found, 'axe-core findings').toEqual([]);
  const { measured, under } = await page.evaluate(measureTargets, undefined);
  expect(measured, 'interactive elements measured').toBeGreaterThan(0);
  expect(under, 'interactive elements under --size-target-min').toEqual([]);
  await expectUnclipped(page, isOneLanguage);
}
