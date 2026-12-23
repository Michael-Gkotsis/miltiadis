/**
 * The two accessibility checks a journey runs on a page it shows (M0 plan 8; STD-A11Y-02).
 *
 * @remarks
 * Owns: running axe-core on the page and the 44 by 44 check of every interactive element.
 * Does not own: the measuring (`measureTargets`, shared with canary S-11).
 * Runs in: Node 24 (Playwright's runner).
 *
 * axe-core's source is put into the page by the test, through the DevTools protocol; the application
 * never holds it.
 */
import { expect, type Page } from '@playwright/test';
import axe from 'axe-core';
import { measureTargets } from '../../src/renderer/shared/lib/measure-targets.ts';

/** Expects no finding of axe-core's rules and no interactive element under the minimum size. */
export async function expectAccessible(page: Page): Promise<void> {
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
}
